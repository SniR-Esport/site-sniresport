-- SniRDecks > onglet « Test » : duels entre joueurs (cartes en jeu), échange de doublons contre des packs, fusion.
-- VERSION 8 : salon (invitation, compétitif ou fun, mises choisies par les deux joueurs, vote du jeu), joueurs en ligne.
-- À coller dans Supabase > SQL Editor > Run (marche que la première version ait été lancée ou non ; peut être relancé sans risque).
-- Tout se décide ici, sur le serveur : questions, réponses, temps, gagnant et transfert des cartes.

create table if not exists public.duels(
  id uuid primary key default gen_random_uuid(),
  code text unique,
  a uuid not null, b uuid, inv uuid, bot boolean not null default false,
  game text not null default '', stake int not null default 0,
  status text not null default 'wait',          -- wait | lobby | play | done | cancel
  sec jsonb not null default '{}'::jsonb,       -- manche en cours (réponse et coups : jamais envoyés tels quels)
  hist jsonb not null default '[]'::jsonb,      -- manches terminées
  sa int not null default 0, sb int not null default 0,
  win text, why text, taken jsonb, pick_dl timestamptz,
  created_at timestamptz not null default now(), upd timestamptz not null default now());
alter table public.duels drop constraint if exists duels_stake_check;
alter table public.duels alter column game set default '';
alter table public.duels add column if not exists mode text;                       -- c = compétitif (cartes en jeu), f = pour le fun
alter table public.duels add column if not exists ma jsonb not null default '[]';  -- mise du joueur a : [{"id":"…","s":true|false}, …]
alter table public.duels add column if not exists mb jsonb not null default '[]';
alter table public.duels add column if not exists votes jsonb;                     -- votes et tirage du jeu
alter table public.duels add column if not exists pa timestamptz not null default now();  -- dernière présence de chaque joueur
alter table public.duels add column if not exists pb timestamptz not null default now();
update public.duels set status='done' where status='pick';
update public.duels set mode='c' where mode is null and stake>0 and not bot;
create index if not exists duels_a on public.duels(a, status);
create index if not exists duels_b on public.duels(b, status);
alter table public.duels enable row level security;   -- aucune règle : personne ne lit la table directement
revoke all on public.duels from anon, authenticated;

-- joueurs connectés en ce moment sur le site (hide = ne veut pas apparaître)
create table if not exists public.duel_online(uid uuid primary key, at timestamptz not null default now(), hide boolean not null default false);
alter table public.duel_online enable row level security;
revoke all on public.duel_online from anon, authenticated;

-- anciennes fonctions de la première version
drop function if exists public.duel_create(text,int,uuid,boolean);
drop function if exists public.duel_join(text,int);
drop function if exists public.duel_pick(uuid,jsonb);

-- ===== outils internes =====
create or replace function public._dl_ms(t timestamptz) returns bigint language sql immutable set search_path=public as $$ select (extract(epoch from t)*1000)::bigint $$;

create or replace function public._dl_name(p uuid) returns text language sql stable security definer set search_path=public as $$
  select left(coalesce((select coalesce(nullif(trim(u.raw_user_meta_data->>'pseudo'),''), nullif(u.raw_user_meta_data->'custom_claims'->>'global_name',''),
    nullif(u.raw_user_meta_data->>'full_name',''), nullif(u.raw_user_meta_data->>'name','')) from auth.users u where u.id=p),'Joueur'),32) $$;

create or replace function public._dl_who(p uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('n',public._dl_name(p),'av',(select u.raw_user_meta_data->>'avatar_url' from auth.users u where u.id=p and u.raw_user_meta_data->>'avatar_url' like 'https://cdn.discordapp.com/%')) $$;

create or replace function public._dl_cards() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce((select data->'cards' from public.docs where collection='sniredecks' and id='config'),'[]'::jsonb) $$;

create or replace function public._dl_int(p text) returns bigint language sql immutable set search_path=public as $$ select case when p ~ '^[0-9]{1,15}$' then p::bigint else 0 end $$;

-- nombre total de cartes qui existent encore dans le jeu
create or replace function public._dl_total(p uuid) returns bigint language sql stable security definer set search_path=public as $$
  select coalesce(sum(public._dl_int(e.value)),0)::bigint from public.docs d, jsonb_each_text(d.data->'c') e
   where d.collection='deckcol' and d.id=p::text and exists(select 1 from jsonb_array_elements(public._dl_cards()) k where k->>'id'=e.key) $$;

-- ajoute (n > 0) ou retire (n < 0) un exemplaire ; sh = exemplaire brillant
create or replace function public._dl_move(p uuid, card text, n int, sh boolean) returns void language plpgsql security definer set search_path=public as $$
declare d jsonb; c jsonb; s jsonb; t jsonb; q bigint; qs bigint; nw bigint := public._dl_ms(clock_timestamp());
begin
  insert into public.docs(collection,id,data,updated_at) values('deckcol',p::text,jsonb_build_object('c',jsonb_build_object('_ep',1),'s','{}'::jsonb,'t','{}'::jsonb,'uid',p::text),now()) on conflict (collection,id) do nothing;
  select data into d from public.docs where collection='deckcol' and id=p::text for update;
  c:=coalesce(d->'c','{}'); s:=coalesce(d->'s','{}'); t:=coalesce(d->'t','{}');
  q:=public._dl_int(c->>card)+n; qs:=public._dl_int(s->>card)+case when sh then n else 0 end;
  if q<0 or qs<0 then raise exception 'carte absente'; end if;
  if q=0 then c:=c-card; s:=s-card; t:=t-card;
  else c:=jsonb_set(c,array[card],to_jsonb(q)); qs:=least(qs,q);
    if qs>0 then s:=jsonb_set(s,array[card],to_jsonb(qs)); else s:=s-card; end if;
    if n>0 then t:=jsonb_set(t,array[card],jsonb_build_array(coalesce(t->card->0,to_jsonb(nw)),nw)); end if;
  end if;
  if n>0 then c:=jsonb_set(c,array['_a_'||card],to_jsonb(public._dl_int(c->>('_a_'||card))+n)); end if;   -- total obtenu depuis le début
  c:=jsonb_set(c,'{_adm}',to_jsonb(greatest(nw,public._dl_int(c->>'_adm')+1)));   -- les navigateurs remplacent alors leur copie
  update public.docs set data=d||jsonb_build_object('c',c,'s',s,'t',t), updated_at=now() where collection='deckcol' and id=p::text;
end $$;

-- lvl : difficulté du drapeau, de 1 (très connu) à 5 (très dur)
drop function if exists public._dl_countries();
create function public._dl_countries() returns table(k text, n text, cap text, lvl int) language sql immutable set search_path=public as $$ values
('fr','France','Paris',1),('be','Belgique','Bruxelles',1),('ch','Suisse','Berne',1),('de','Allemagne','Berlin',1),('es','Espagne','Madrid',1),('pt','Portugal','Lisbonne',1),('it','Italie','Rome',1),('gb','Royaume-Uni','Londres',1),
('us','États-Unis','Washington',1),('ca','Canada','Ottawa',1),('br','Brésil','Brasilia',1),('jp','Japon','Tokyo',1),('cn','Chine','Pékin',1),('ma','Maroc','Rabat',1),('dz','Algérie','Alger',1),('tn','Tunisie','Tunis',1),
('ie','Irlande','Dublin',2),('nl','Pays-Bas','Amsterdam',2),('se','Suède','Stockholm',2),('gr','Grèce','Athènes',2),('pl','Pologne','Varsovie',2),('ua','Ukraine','Kyiv',2),('tr','Turquie','Ankara',2),('hr','Croatie','Zagreb',2),
('ar','Argentine','Buenos Aires',2),('mx','Mexique','Mexico',2),('au','Australie','Canberra',2),('kr','Corée du Sud','Séoul',2),('in','Inde','New Delhi',2),('sn','Sénégal','Dakar',2),('cm','Cameroun','Yaoundé',2),('ci','Côte d''Ivoire','Yamoussoukro',2),
('dk','Danemark','Copenhague',2),('at','Autriche','Vienne',2),('za','Afrique du Sud','Pretoria',2),('no','Norvège','Oslo',3),('fi','Finlande','Helsinki',3),('ro','Roumanie','Bucarest',3),('cz','Tchéquie','Prague',3),('hu','Hongrie','Budapest',3),
('eg','Égypte','Le Caire',3),('co','Colombie','Bogota',3),('cl','Chili','Santiago',3),('pe','Pérou','Lima',3),('uy','Uruguay','Montevideo',3),('jm','Jamaïque','Kingston',3),('cu','Cuba','La Havane',3),('th','Thaïlande','Bangkok',3),
('vn','Viêt Nam','Hanoï',3),('sa','Arabie saoudite','Riyad',3),('qa','Qatar','Doha',3),('lb','Liban','Beyrouth',3),('ng','Nigeria','Abuja',3),('ml','Mali','Bamako',3),('nz','Nouvelle-Zélande','Wellington',3),('is','Islande','Reykjavik',3),
('lu','Luxembourg','Luxembourg',3),('rs','Serbie','Belgrade',3),('al','Albanie','Tirana',3),('bg','Bulgarie','Sofia',4),('si','Slovénie','Ljubljana',4),('sk','Slovaquie','Bratislava',4),('ba','Bosnie-Herzégovine','Sarajevo',4),('mk','Macédoine du Nord','Skopje',4),
('ee','Estonie','Tallinn',4),('lv','Lettonie','Riga',4),('lt','Lituanie','Vilnius',4),('mt','Malte','La Valette',4),('cy','Chypre','Nicosie',4),('ge','Géorgie','Tbilissi',4),('am','Arménie','Erevan',4),('az','Azerbaïdjan','Bakou',4),
('gh','Ghana','Accra',4),('ke','Kenya','Nairobi',4),('mg','Madagascar','Antananarivo',4),('ga','Gabon','Libreville',4),('ve','Venezuela','Caracas',4),('ec','Équateur','Quito',4),('py','Paraguay','Asuncion',4),('ht','Haïti','Port-au-Prince',4),
('cr','Costa Rica','San José',4),('pa','Panama','Panama',4),('id','Indonésie','Jakarta',4),('my','Malaisie','Kuala Lumpur',4),('ph','Philippines','Manille',4),('ae','Émirats arabes unis','Abou Dabi',4),('jo','Jordanie','Amman',4),('kz','Kazakhstan','Astana',4),
('np','Népal','Katmandou',4),('md','Moldavie','Chisinau',5),('et','Éthiopie','Addis-Abeba',5),('ao','Angola','Luanda',5),('mz','Mozambique','Maputo',5),('mn','Mongolie','Oulan-Bator',5),('fj','Fidji','Suva',5),('kg','Kirghizistan','Bichkek',5),
('tj','Tadjikistan','Douchanbé',5),('tm','Turkménistan','Achgabat',5),('uz','Ouzbékistan','Tachkent',5),('bt','Bhoutan','Thimphou',5),('bn','Brunei','Bandar Seri Begawan',5),('ki','Kiribati','Tarawa-Sud',5),('pw','Palaos','Ngerulmud',5),('vu','Vanuatu','Port-Vila',5),
('nr','Nauru','Yaren',5),('tv','Tuvalu','Funafuti',5),('sb','Îles Salomon','Honiara',5),('ws','Samoa','Apia',5),('pg','Papouasie-Nouvelle-Guinée','Port Moresby',5),('km','Comores','Moroni',5),('dj','Djibouti','Djibouti',5),('er','Érythrée','Asmara',5),
('ls','Lesotho','Maseru',5),('sz','Eswatini','Mbabane',5),('bw','Botswana','Gaborone',5),('na','Namibie','Windhoek',5),('zm','Zambie','Lusaka',5),('mw','Malawi','Lilongwe',5),('rw','Rwanda','Kigali',5),('bi','Burundi','Gitega',5),
('gm','Gambie','Banjul',5),('sl','Sierra Leone','Freetown',5),('st','Sao Tomé-et-Principe','São Tomé',5),('sc','Seychelles','Victoria',5),('mu','Maurice','Port-Louis',5),('sr','Suriname','Paramaribo',5),('gy','Guyana','Georgetown',5),('bz','Belize','Belmopan',5),
('dm','Dominique','Roseau',5),('kn','Saint-Christophe-et-Niévès','Basseterre',5),('tl','Timor oriental','Dili',5) $$;

-- prépare la manche suivante
create or replace function public._dl_next(d public.duels, wait_ms int) returns jsonb language plpgsql volatile set search_path=public as $$
declare r int := coalesce((d.sec->>'r')::int,0)+1; q jsonb := '{}'; ans text; lim int := 20000; x record; o jsonb; v int; a int; b int; op int; arr int[]; now_ bigint := public._dl_ms(clock_timestamp()); mb text; tb int; ub jsonb; ua jsonb; seen jsonb := coalesce(d.sec->'seen','[]'); base int := coalesce((d.sec->>'base')::int,0); nv int;
begin
  ua:=coalesce(d.sec->'ua','[]'); ub:=coalesce(d.sec->'ub','[]');
  -- jeux à 3 vies : un cran plus dur toutes les 3 manches, et retour au plus facile dès qu'un joueur perd une vie (base = cette manche)
  if d.game in ('pays','calcul') then nv:=least(5,1+(r-1-base)/3); end if;
  if d.game in ('pays','capitale') then
    if d.game='pays' then
      lim:=5000;
      select * into x from public._dl_countries() c where not seen ? c.k order by abs(c.lvl-nv), random() limit 1;
    else
      lim:=12000;
      select * into x from public._dl_countries() c where not seen ? c.k and c.lvl<=4 and c.n<>c.cap order by random() limit 1;
    end if;
    seen:=seen||to_jsonb(x.k);
    select jsonb_agg(z.n order by z.o) into o from (select y.n, random() o from (select x.n union all (select c.n from public._dl_countries() c where c.k<>x.k and (x.k||c.k) not in ('nllu','lunl') order by case when d.game='pays' then greatest(1,abs(c.lvl-x.lvl)) end, random() limit 3)) y) z;
    select (i-1)::text into ans from jsonb_array_elements_text(o) with ordinality e(t,i) where t=x.n;
    q:=case when d.game='pays' then jsonb_build_object('f',x.k,'o',o) else jsonb_build_object('t',x.cap,'o',o) end;
  elsif d.game='calcul' then
    lim:=(array[5000,6000,8000,10000,12000])[nv]; op:=floor(random()*3)::int;
    if nv=1 then
      if op<2 then a:=1+floor(random()*9)::int; b:=1+floor(random()*9)::int; v:=a+b; q:=jsonb_build_object('t',a||' + '||b);
      else a:=6+floor(random()*9)::int; b:=1+floor(random()*5)::int; v:=a-b; q:=jsonb_build_object('t',a||' − '||b); end if;
    elsif nv=2 then
      if op=0 then a:=11+floor(random()*30)::int; b:=3+floor(random()*15)::int; v:=a+b; q:=jsonb_build_object('t',a||' + '||b);
      elsif op=1 then a:=20+floor(random()*20)::int; b:=3+floor(random()*13)::int; v:=a-b; q:=jsonb_build_object('t',a||' − '||b);
      else a:=2+floor(random()*4)::int; b:=2+floor(random()*9)::int; v:=a*b; q:=jsonb_build_object('t',a||' × '||b); end if;
    elsif nv=3 then
      if op=0 then a:=25+floor(random()*60)::int; b:=15+floor(random()*60)::int; v:=a+b; q:=jsonb_build_object('t',a||' + '||b);
      elsif op=1 then a:=50+floor(random()*50)::int; b:=14+floor(random()*34)::int; v:=a-b; q:=jsonb_build_object('t',a||' − '||b);
      else a:=4+floor(random()*6)::int; b:=6+floor(random()*4)::int; v:=a*b; q:=jsonb_build_object('t',a||' × '||b); end if;
    elsif nv=4 then
      if op=0 then a:=3+floor(random()*7)::int; b:=4+floor(random()*6)::int; op:=6+floor(random()*24)::int; v:=a*b+op; q:=jsonb_build_object('t',a||' × '||b||' + '||op);
      elsif op=1 then a:=12+floor(random()*14)::int; b:=3+floor(random()*6)::int; v:=a*b; q:=jsonb_build_object('t',a||' × '||b);
      else a:=110+floor(random()*90)::int; b:=25+floor(random()*60)::int; v:=a-b; q:=jsonb_build_object('t',a||' − '||b); end if;
    else
      if op=0 then a:=11+floor(random()*9)::int; b:=11+floor(random()*9)::int; v:=a*b; q:=jsonb_build_object('t',a||' × '||b);
      elsif op=1 then a:=12+floor(random()*18)::int; b:=4+floor(random()*6)::int; op:=13+floor(random()*35)::int; v:=a*b-op; q:=jsonb_build_object('t',a||' × '||b||' − '||op);
      else a:=145+floor(random()*400)::int; b:=126+floor(random()*330)::int; v:=a+b; q:=jsonb_build_object('t',a||' + '||b); end if;
    end if;
    select array_agg(z) into arr from (select w z from (select v w union all (select v+k from unnest(array[-10,-3,-2,-1,1,2,3,10]) k where v+k>=0 order by random() limit 3)) y order by random()) z2;
    ans:=(array_position(arr,v)-1)::text; q:=q||jsonb_build_object('o',to_jsonb(arr));
  elsif d.game='nombre' then ans:=(1+floor(random()*100)::int)::text;
  elsif d.game='bataille' and (r-1)%5=0 then ua:='[]'; ub:='[]';
  end if;
  if d.bot then
    tb:=2500+floor(random()*5000);
    if d.game in ('pays','calcul') then tb:=lim*(.3+.5*random()); mb:=case when random()<(array[.95,.85,.7,.55,.4])[nv] then ans else floor(random()*4)::int::text end;
    elsif d.game='capitale' then mb:=case when random()<.55 then ans else floor(random()*4)::int::text end;
    elsif d.game='chifoumi' then mb:=(array['p','f','c'])[1+floor(random()*3)::int];
    elsif d.game='nombre' then mb:=(15+floor(random()*70)::int)::text;
    elsif d.game='penalty' then mb:=(array['g','c','d'])[1+floor(random()*3)::int]||(array['g','c','d'])[1+floor(random()*3)::int];
    else select i::text into mb from generate_series(1,5) i where not ub @> to_jsonb(i) order by random() limit 1; end if;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('r',r,'q',q,'ans',ans,'t0',now_+wait_ms,'dl',now_+wait_ms+lim,'lim',lim,'ua',ua,'ub',ub,'seen',seen,'base',base,'lv',nv,'mb',mb,'tb',tb,'xa',coalesce((d.sec->>'xa')::int,0),'xb',coalesce((d.sec->>'xb')::int,0)));
end $$;

-- une mise est valable si : 1 à 10 cartes, toutes dans la collection du joueur (brillantes comprises)
create or replace function public._dl_okstake(u uuid, m jsonb) returns boolean language sql stable security definer set search_path=public as $$
  select jsonb_typeof(m)='array' and jsonb_array_length(m) between 1 and 10 and not exists(
    select 1 from (select e->>'id' id, count(*) filter (where (e->>'s')='true') ns, count(*) filter (where (e->>'s') is distinct from 'true') nn from jsonb_array_elements(m) e group by 1) x
     left join public.docs d on d.collection='deckcol' and d.id=u::text
    where coalesce(x.id,'') !~ '^[^_]' or not exists(select 1 from jsonb_array_elements(public._dl_cards()) z where z->>'id'=x.id)
       or public._dl_int(d.data->'s'->>x.id)<x.ns or public._dl_int(d.data->'c'->>x.id)-public._dl_int(d.data->'s'->>x.id)<x.nn) $$;

-- fin de partie : en compétitif, le gagnant reçoit la mise du perdant
create or replace function public._dl_end(d public.duels, w text, y text) returns public.duels language plpgsql security definer set search_path=public as $$
declare it jsonb; tk jsonb:='[]'; l uuid; g uuid;
begin
  d.win:=w; d.why:=y; d.upd:=now(); d.status:='done';
  if w is not null and d.mode='c' and not d.bot then
    l:=case when w='a' then d.b else d.a end; g:=case when w='a' then d.a else d.b end;
    for it in select * from jsonb_array_elements(case when w='a' then d.mb else d.ma end) loop
      begin
        perform public._dl_move(l,it->>'id',-1,coalesce((it->>'s')::boolean,false)); perform public._dl_move(g,it->>'id',1,coalesce((it->>'s')::boolean,false)); tk:=tk||it;
      exception when raise_exception then null;   -- carte disparue entre-temps : on passe à la suivante
      end;
    end loop;
    d.taken:=tk;
  end if;
  return d;
end $$;

-- lance la partie une fois le jeu choisi : même vote = ce jeu ; votes différents = tirage au sort entre TOUS les jeux
create or replace function public._dl_start(d public.duels) returns public.duels language plpgsql security definer set search_path=public as $$
declare va text:=d.sec->>'va'; vb text:=d.sec->>'vb'; al text[]:=array['chifoumi','pays','calcul','nombre','bataille']; rnd boolean;
begin
  rnd:=(va is null and vb is null) or (va is not null and vb is not null and va<>vb);
  d.game:=case when rnd then al[1+floor(random()*array_length(al,1))::int] else coalesce(va,vb) end;
  d.votes:=jsonb_build_object('a',va,'b',vb,'rnd',rnd); d.sec:='{}'::jsonb; d.status:='play';
  d.sec:=public._dl_next(d,case when rnd then 7000 else 5500 end); return d;
end $$;

-- fait avancer un duel : coups joués, temps écoulé, choix automatique. À appeler avec la ligne verrouillée.
create or replace function public._dl_tick(p uuid) returns public.duels language plpgsql security definer set search_path=public as $$
declare d public.duels; s jsonb; ma text; mb text; pa int:=0; pb int:=0; now_ bigint; r int; lim numeric; fin boolean:=false; xa int; xb int; ta text; tb text;
begin
  select * into d from public.duels where id=p for update;
  if not found then return null; end if;
  now_:=public._dl_ms(clock_timestamp());
  if d.status='wait' and d.created_at<now()-interval '30 minutes' then d.status:='cancel'; d.why:='expire'; d.upd:=now();
  elsif d.status='wait' and d.inv is not null and d.created_at<now()-interval '90 seconds' then d.status:='cancel'; d.why:='expire'; d.upd:=now();
  elsif d.status='lobby' then
    if d.pa<now()-interval '45 seconds' or d.pb<now()-interval '45 seconds' then d.status:='cancel'; d.why:='parti'; d.upd:=now();
    elsif d.sec->>'ph'='vote' and (d.sec ? 'va' and d.sec ? 'vb' or (d.sec->>'vdl')::bigint<now_) then d:=public._dl_start(d); d.upd:=now();
    else return d; end if;
  elsif d.status='play' then
    s:=d.sec; ma:=s->>'ma'; mb:=s->>'mb'; r:=(s->>'r')::int; lim:=(s->>'lim')::numeric;
    if (ma is null or mb is null) and now_<=(s->>'dl')::bigint+700 then return d; end if;
    xa:=case when ma is null then (s->>'xa')::int+1 else 0 end; xb:=case when mb is null then (s->>'xb')::int+1 else 0 end;
    if d.game='bataille' then   -- une carte non jouée à temps : la plus petite part toute seule
      if ma is null then select i::text into ma from generate_series(1,5) i where not s->'ua' @> to_jsonb(i) order by i limit 1; end if;
      if mb is null then select i::text into mb from generate_series(1,5) i where not s->'ub' @> to_jsonb(i) order by i limit 1; end if;
      s:=jsonb_set(jsonb_set(s,'{ua}',(s->'ua')||to_jsonb(ma::int)),'{ub}',(s->'ub')||to_jsonb(mb::int));
      pa:=(ma::int>mb::int)::int; pb:=(mb::int>ma::int)::int;
    elsif d.game='chifoumi' then
      pa:=(ma is not null and (mb is null or ma||mb in ('pc','cf','fp')))::int; pb:=(mb is not null and (ma is null or mb||ma in ('pc','cf','fp')))::int;
    elsif d.game='nombre' then
      pa:=(ma is not null and (mb is null or abs(ma::int-(s->>'ans')::int)<abs(mb::int-(s->>'ans')::int)))::int;
      pb:=(mb is not null and (ma is null or abs(mb::int-(s->>'ans')::int)<abs(ma::int-(s->>'ans')::int)))::int;
    elsif d.game='penalty' then
      pa:=(ma is not null and (mb is null or left(ma,1)<>right(mb,1)))::int; pb:=(mb is not null and (ma is null or left(mb,1)<>right(ma,1)))::int;
    elsif d.game in ('pays','calcul') then   -- une erreur ou pas de réponse = une faute ; on compte ici les fautes de l'adversaire
      pa:=(mb is distinct from s->>'ans')::int; pb:=(ma is distinct from s->>'ans')::int;
      if pa+pb>0 then s:=jsonb_set(s,'{base}',to_jsonb(r)); end if;
    else   -- quiz : 100 points la bonne réponse + jusqu'à 50 selon la vitesse
      if ma=s->>'ans' then pa:=100+round(50*greatest(0,1-(s->>'ta')::numeric/lim)); end if;
      if mb=s->>'ans' then pb:=100+round(50*greatest(0,1-(s->>'tb')::numeric/lim)); end if;
    end if;
    d.sa:=d.sa+pa; d.sb:=d.sb+pb;
    d.hist:=d.hist||jsonb_build_array(jsonb_build_object('r',r,'q',s->'q','ans',s->'ans','a',ma,'b',mb,'pa',pa,'pb',pb));
    s:=jsonb_set(jsonb_set(s,'{xa}',to_jsonb(xa)),'{xb}',to_jsonb(xb)); d.sec:=s; d.upd:=now();
    if xa>=2 and xb>=2 then d.status:='cancel'; d.why:='absents';
    elsif xa>=3 then d:=public._dl_end(d,'b','absent'); elsif xb>=3 then d:=public._dl_end(d,'a','absent');
    else
      fin:=case when d.game in ('chifoumi','nombre') then greatest(d.sa,d.sb)>=3 when d.game in ('pays','calcul') then greatest(d.sa,d.sb)>=3 and d.sa<>d.sb when d.game='penalty' then r>=5 and d.sa<>d.sb when d.game='bataille' then r%5=0 and d.sa<>d.sb else r>=7 and d.sa<>d.sb end;
      if fin or r>=(case when d.game in ('pays','calcul') then 60 else 15 end) then d:=public._dl_end(d,case when d.sa>d.sb then 'a' when d.sb>d.sa then 'b' end,'score');
      else d.sec:=public._dl_next(d,case when d.game in ('pays','capitale','calcul') then 2600 else 3000 end); end if;
    end if;
  else return d; end if;
  update public.duels set status=d.status,why=d.why,win=d.win,sec=d.sec,hist=d.hist,sa=d.sa,sb=d.sb,taken=d.taken,game=d.game,votes=d.votes,upd=d.upd where id=d.id;
  return d;
end $$;

-- ce que le joueur a le droit de voir (jamais la réponse ni le coup adverse avant la fin de la manche)
create or replace function public._dl_view(d public.duels, u uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare me text:=case when d.a=u then 'a' else 'b' end; ot text:=case when d.a=u then 'b' else 'a' end; o jsonb; s jsonb:=d.sec;
begin
  o:=jsonb_build_object('id',d.id,'code',d.code,'game',d.game,'stake',d.stake,'status',d.status,'bot',d.bot,'me',me,'why',d.why,'win',d.win,'now',public._dl_ms(clock_timestamp()),
    'sme',case when me='a' then d.sa else d.sb end,'sop',case when me='a' then d.sb else d.sa end,'taken',d.taken,'mode',d.mode,
    'mst',case when me='a' then d.ma else d.mb end,'ost',case when me='a' then d.mb else d.ma end,'opid',case when me='a' then d.b else d.a end,
    'vote',case when d.votes is not null then jsonb_build_object('me',d.votes->me,'op',d.votes->ot,'rnd',d.votes->'rnd') end,
    'p',public._dl_who(u),'inv',case when d.inv is not null then public._dl_who(d.inv) end,
    'op',case when d.bot then jsonb_build_object('n','SniR Bot') when me='a' and d.b is not null then public._dl_who(d.b) when me='b' then public._dl_who(d.a) end,
    'hist',(select coalesce(jsonb_agg(jsonb_build_object('r',h->'r','q',h->'q','ans',h->'ans','me',h->me,'op',h->case when me='a' then 'b' else 'a' end,'pme',h->('p'||me),'pop',h->case when me='a' then 'pb' else 'pa' end)),'[]'::jsonb) from jsonb_array_elements(d.hist) h));
  if d.status='play' then
    o:=o||jsonb_build_object('rd',jsonb_build_object('r',s->'r','t0',s->'t0','dl',s->'dl','lim',s->'lim','lv',s->'lv',
      'q',case when public._dl_ms(clock_timestamp())>=(s->>'t0')::bigint-250 then s->'q' end,   -- la question n'est envoyée qu'au départ de la manche
      'mine',s->('m'||me),'opok',case when d.bot then false else s ? case when me='a' then 'mb' else 'ma' end end,'used',s->('u'||me),'opused',s->case when me='a' then 'ub' else 'ua' end));
  elsif d.status='lobby' then
    o:=o||jsonb_build_object('lb',jsonb_build_object('ph',s->'ph','v',s->'v','vdl',s->'vdl','note',s->'note',
      'mine',s->((case s->>'ph' when 'mode' then 'm' else 'v' end)||me),'opok',case s->>'ph' when 'stake' then coalesce((s->>('ok'||ot))::boolean,false) else s ? ((case s->>'ph' when 'mode' then 'm' else 'v' end)||ot) end,
      'ok',coalesce((s->>('ok'||me))::boolean,false),'mw',coalesce(s->('w'||me),'[]'),'ow',coalesce(s->('w'||ot),'[]'),
      'here',(case when me='a' then d.pb else d.pa end)>now()-interval '12 seconds'));
  end if;
  return o;
end $$;

-- duel en cours d'un joueur (après mise à jour)
create or replace function public._dl_live(u uuid, only_stake boolean default false) returns uuid language plpgsql security definer set search_path=public as $$
declare x record; d public.duels;
begin
  for x in select id from public.duels where (a=u or b=u) and status in ('lobby','play') order by created_at loop
    d:=public._dl_tick(x.id);
    if d.status in ('lobby','play') and (not only_stake or d.mode='c') then return d.id; end if;
  end loop;
  return null;
end $$;

-- ===== fonctions appelées par le site =====
-- p_to vide = code de groupe ; p_to = invitation d'un joueur en ligne ; p_bot = nom du jeu contre le bot
create or replace function public.duel_open(p_to uuid default null, p_bot text default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); d public.duels; cd text; al text:='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if u is null then return '{"err":"Connecte-toi pour jouer."}'; end if;
  if p_bot is not null and p_bot not in ('chifoumi','pays','calcul','nombre','bataille') then return '{"err":"Choix invalide."}'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  if public._dl_live(u) is not null then return '{"err":"Tu as déjà un duel en cours."}'; end if;
  if p_to is not null then
    if p_to=u or not exists(select 1 from public.duel_online where uid=p_to and not hide and at>now()-interval '45 seconds') then return '{"err":"Ce joueur n''est plus en ligne."}'; end if;
    if public._dl_live(p_to) is not null then return '{"err":"Ce joueur est déjà en duel."}'; end if;
    if exists(select 1 from public.duels where a=u and inv=p_to and why='refus' and upd>now()-interval '30 seconds') then return '{"err":"Il vient de refuser. Attends un peu avant de le réinviter."}'; end if;
  end if;
  update public.duels set status='cancel', why='remplace', upd=now() where a=u and status='wait';
  loop
    select string_agg(substr(al,1+floor(random()*length(al))::int,1),'') into cd from generate_series(1,5);
    exit when not exists(select 1 from public.duels where code=cd);
  end loop;
  insert into public.duels(code,a,inv,bot,game,mode) values(cd,u,p_to,p_bot is not null,coalesce(p_bot,''),case when p_bot is not null then 'f' end) returning * into d;
  if d.bot then d.sec:=public._dl_next(d,3500); d.status:='play'; update public.duels set sec=d.sec,status='play' where id=d.id; end if;
  return public._dl_view(d,u);
end $$;

drop function if exists public.duel_peek(text);
create or replace function public.duel_join(p_code text) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.duels; u uuid:=auth.uid();
begin
  if u is null then return '{"err":"Connecte-toi pour jouer."}'; end if;
  select * into d from public.duels where code=upper(trim(p_code));
  if not found or (d.inv is not null and u not in (d.inv,d.a)) then return '{"err":"Aucun duel avec ce code."}'; end if;
  if d.a=u or d.b=u then return jsonb_build_object('mine',d.id); end if;
  perform pg_advisory_xact_lock(hashtext(least(d.a,u)::text)); perform pg_advisory_xact_lock(hashtext(greatest(d.a,u)::text));
  d:=public._dl_tick(d.id);
  if d.status<>'wait' then return '{"err":"Cette invitation n''est plus valable."}'; end if;
  if d.pa<now()-interval '20 seconds' then return '{"err":"Ton adversaire a quitté la page d''attente. Demande-lui d''y revenir."}'; end if;
  if public._dl_live(u) is not null then return '{"err":"Tu as déjà un duel en cours."}'; end if;
  if public._dl_live(d.a) is not null then return '{"err":"Ton adversaire est déjà en duel."}'; end if;
  update public.duels set status='cancel', why='remplace', upd=now() where a=u and status='wait';
  update public.duels set b=u,status='lobby',sec='{"ph":"mode","v":0}',pa=now(),pb=now(),upd=now() where id=d.id returning * into d;
  return public._dl_view(d,u);
end $$;

-- choix dans le salon : mode (c/f), stake (cartes misées), want (cartes demandées à l'autre), ok (valider les deux mises), vote (jeu)
create or replace function public.duel_lobby(p_id uuid, p_act text, p_val jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.duels; u uuid:=auth.uid(); me text; s jsonb; ph text;
begin
  if u is null or not exists(select 1 from public.duels where id=p_id and (a=u or b=u)) then return '{"err":"Duel introuvable."}'; end if;
  d:=public._dl_tick(p_id); if d.status<>'lobby' then return public._dl_view(d,u); end if;
  me:=case when d.a=u then 'a' else 'b' end; s:=d.sec; ph:=s->>'ph';
  if p_act='mode' and ph='mode' and p_val#>>'{}' in ('c','f') then
    s:=s||jsonb_build_object('m'||me,p_val#>>'{}');
    if s ? 'ma' and s ? 'mb' then
      if s->>'ma'='c' and s->>'mb'='c' and public._dl_total(d.a)>0 and public._dl_total(d.b)>0 then d.mode:='c'; s:=s||'{"ph":"stake"}';
      else   -- pas d'accord : personne ne mise de cartes sans l'avoir voulu
        s:=s||jsonb_build_object('ph','vote','vdl',public._dl_ms(clock_timestamp())+30000,'note',case when s->>'ma'<>s->>'mb' then 'desaccord' when s->>'ma'='c' then 'vide' end); d.mode:='f'; end if;
    end if;
  elsif p_act='stake' and ph='stake' then
    if p_val<>'[]'::jsonb and not public._dl_okstake(u,p_val) then return '{"err":"Mise impossible : 10 cartes au maximum, et seulement des cartes que tu as."}'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('id',e->>'id','s',coalesce((e->>'s')::boolean,false))),'[]') into p_val from jsonb_array_elements(p_val) e;
    if me='a' then d.ma:=p_val; else d.mb:=p_val; end if;
    s:=(s-'oka'-'okb')||jsonb_build_object('v',(s->>'v')::int+1);   -- toute modification annule les deux validations
  elsif p_act='want' and ph='stake' and jsonb_typeof(p_val)='array' and jsonb_array_length(p_val)<=10 and length(p_val::text)<2000 then
    s:=s||jsonb_build_object('w'||me,(select coalesce(jsonb_agg(distinct e),'[]') from jsonb_array_elements_text(p_val) e));
  elsif p_act='ok' and ph='stake' then
    if coalesce((p_val->>'on')::boolean,false) then
      if (p_val->>'v')::int is distinct from (s->>'v')::int then return public._dl_view(d,u); end if;   -- la mise d'en face vient de changer : on ne valide que ce qu'on a vu
      if not public._dl_okstake(d.a,d.ma) or not public._dl_okstake(d.b,d.mb) then return '{"err":"Il faut au moins une carte misée de chaque côté."}'; end if;
      s:=s||jsonb_build_object('ok'||me,true);
      if s ? 'oka' and s ? 'okb' then s:=s||jsonb_build_object('ph','vote','vdl',public._dl_ms(clock_timestamp())+30000); d.stake:=jsonb_array_length(d.ma)+jsonb_array_length(d.mb); end if;
    else s:=s-('ok'||me); end if;
  elsif p_act='vote' and ph='vote' and p_val#>>'{}' in ('chifoumi','pays','calcul','nombre','bataille') then
    s:=s||jsonb_build_object('v'||me,p_val#>>'{}');
  end if;
  update public.duels set sec=s,mode=d.mode,ma=d.ma,mb=d.mb,stake=d.stake,upd=now() where id=p_id;
  d:=public._dl_tick(p_id); return public._dl_view(d,u);
end $$;

-- cartes de l'adversaire (seulement pendant le choix des mises)
create or replace function public.duel_cards(p_id uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('c',(select coalesce(jsonb_object_agg(e.key,e.value),'{}') from jsonb_each(k.data->'c') e where e.key !~ '^_'),'s',coalesce(k.data->'s','{}'))
    from public.duels d join public.docs k on k.collection='deckcol' and k.id=(case when d.a=auth.uid() then d.b else d.a end)::text
   where d.id=p_id and auth.uid() in (d.a,d.b) and d.status='lobby' and d.sec->>'ph'='stake' $$;

-- présence sur le site + invitation reçue (appelée toutes les 10 secondes par les comptes connectés)
create or replace function public.duel_ping(p_hide boolean default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); d public.duels;
begin
  if u is null then return null; end if;
  insert into public.duel_online(uid,at,hide) values(u,now(),coalesce(p_hide,false)) on conflict (uid) do update set at=now(),hide=coalesce(p_hide,duel_online.hide);
  select * into d from public.duels where inv=u and status='wait' and created_at>now()-interval '90 seconds' and pa>now()-interval '20 seconds' order by created_at desc limit 1;
  if not found then return '{}'; end if;
  return jsonb_build_object('inv',jsonb_build_object('id',d.id,'code',d.code,'from',public._dl_who(d.a)));
end $$;

create or replace function public.duel_state(p_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.duels; u uuid:=auth.uid();
begin
  if u is null or not exists(select 1 from public.duels where id=p_id and (a=u or b=u)) then return '{"err":"Duel introuvable."}'; end if;
  update public.duels set pa=case when a=u then now() else pa end, pb=case when b=u then now() else pb end where id=p_id and status in ('wait','lobby','play');   -- le joueur est bien devant sa page
  d:=public._dl_tick(p_id); return public._dl_view(d,u);
end $$;

create or replace function public.duel_move(p_id uuid, p_round int, p_move text) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.duels; u uuid:=auth.uid(); me text; ok boolean; now_ bigint:=public._dl_ms(clock_timestamp());
begin
  if u is null or not exists(select 1 from public.duels where id=p_id and (a=u or b=u)) then return '{"err":"Duel introuvable."}'; end if;
  d:=public._dl_tick(p_id); me:=case when d.a=u then 'a' else 'b' end;
  if d.status='play' and (d.sec->>'r')::int=p_round and not d.sec ? ('m'||me) and now_>=(d.sec->>'t0')::bigint-300 then
    ok:=case d.game when 'chifoumi' then p_move in ('p','f','c') when 'penalty' then p_move ~ '^[gcd][gcd]$'
      when 'nombre' then p_move ~ '^([1-9][0-9]?|100)$' when 'bataille' then p_move ~ '^[1-5]$' and not (d.sec->('u'||me)) @> to_jsonb(left(regexp_replace(p_move,'[^0-9]','','g')||'0',1)::int) else p_move ~ '^[0-3]$' end;
    if ok then
      update public.duels set sec=sec||jsonb_build_object('m'||me,p_move,'t'||me,greatest(0,now_-(d.sec->>'t0')::bigint)),upd=now() where id=p_id;
      d:=public._dl_tick(p_id);
    end if;
  end if;
  return public._dl_view(d,u);
end $$;

-- abandonner (l'adversaire gagne) ou annuler un duel en attente
create or replace function public.duel_quit(p_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.duels; u uuid:=auth.uid();
begin
  if u is null then return '{"err":"Connecte-toi pour jouer."}'; end if;
  select * into d from public.duels where id=p_id for update;
  if not found then return '{"err":"Duel introuvable."}'; end if;
  if d.status='wait' and (d.a=u or d.inv=u) then update public.duels set status='cancel',why=case when d.inv=u then 'refus' else 'annule' end,upd=now() where id=p_id; return '{"ok":true}'; end if;
  if not coalesce(d.a=u or d.b=u,false) then return '{"err":"Duel introuvable."}'; end if;
  d:=public._dl_tick(p_id);
  if d.status='lobby' then update public.duels set status='cancel',why='parti',upd=now() where id=p_id returning * into d;   -- quitter le salon ne coûte rien
  elsif d.status='play' then
    d:=public._dl_end(d,case when d.a=u then 'b' else 'a' end,'abandon');
    update public.duels set status=d.status,win=d.win,why=d.why,taken=d.taken,upd=now() where id=p_id;
  end if;
  return public._dl_view(d,u);
end $$;

-- 10 derniers duels d'un joueur (vus de son côté), affichés sur son profil
create or replace function public._dl_hist(u uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(z.j order by z.upd desc),'[]') from (select upd, jsonb_build_object('game',game,'stake',stake,'r',case when win is null then 'n' when win=case when a=u then 'a' else 'b' end then 'w' else 'l' end,
        'sme',case when a=u then sa else sb end,'sop',case when a=u then sb else sa end,'op',public._dl_name(case when a=u then b else a end),'taken',taken,'at',public._dl_ms(upd)) j
        from public.duels where not bot and status='done' and (a=u or b=u) order by upd desc limit 10) z
$$;

-- accueil : duel en cours, joueurs en ligne, historique, classement
create or replace function public.duel_home() returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); lv uuid; x record;
begin
  if u is null then return '{"err":"Connecte-toi pour jouer."}'; end if;
  lv:=public._dl_live(u);
  for x in select id from public.duels where status='wait' and (a=u or inv=u) and created_at<now()-interval '30 minutes' loop perform public._dl_tick(x.id); end loop;
  return jsonb_build_object('live',lv,'total',public._dl_total(u),
    'wait',(select id from public.duels where a=u and status='wait' limit 1),'hide',coalesce((select hide from public.duel_online where uid=u),false),
    'on',(select coalesce(jsonb_agg(public._dl_who(o.uid)||jsonb_build_object('id',o.uid,'busy',o.busy) order by o.busy, lower(public._dl_name(o.uid))),'[]') from
       (select w.uid, exists(select 1 from public.duels k where (k.a=w.uid or k.b=w.uid) and k.status in ('lobby','play') and (case when k.a=w.uid then k.pa else k.pb end)>now()-interval '45 seconds') busy
          from public.duel_online w where w.uid<>u and not w.hide and w.at>now()-interval '35 seconds' order by w.at desc limit 60) o),
    'hist',public._dl_hist(u),
    'top',(select coalesce(jsonb_agg(public._dl_who(z.p)||jsonb_build_object('w',z.w,'l',z.l,'k',z.k,'me',z.p=u) order by z.w desc, z.l),'[]') from
       (select p, count(*) filter (where ok) w, count(*) filter (where not ok) l, coalesce(sum(case when ok then jsonb_array_length(coalesce(taken,'[]')) else 0 end),0) k from
          (select a p, win='a' ok, taken from public.duels where not bot and stake>0 and status='done' and win is not null union all select b, win='b', taken from public.duels where not bot and stake>0 and status='done' and win is not null) y
         group by p order by 2 desc, 3 limit 20) z));
end $$;

-- ===== doublons =====
create or replace function public._dl_pts(q text) returns int language sql immutable set search_path=public as $$ select case q when 'uncommon' then 2 when 'rare' then 4 when 'vrare' then 8 when 'ultra' then 20 when 'legendary' then 40 when 'mythic' then 100 else 1 end $$;

-- vérifie une liste {"id-carte": nombre} : uniquement des doublons (il reste toujours au moins 1 exemplaire, et les brillantes ne partent jamais)
create or replace function public._dl_dups(u uuid, p jsonb) returns table(id text, n int, q text) language plpgsql security definer set search_path=public as $$
declare dt jsonb;
begin
  if p is null or jsonb_typeof(p)<>'object' or p='{}'::jsonb then raise exception 'Choisis au moins un doublon.'; end if;
  if public._dl_live(u,true) is not null then raise exception 'Termine d''abord ton duel en cours.'; end if;
  select data into dt from public.docs where collection='deckcol' and docs.id=u::text for update;
  if exists(select 1 from jsonb_each_text(p) e where public._dl_int(e.value)<1 or public._dl_int(e.value)>9999 or public._dl_int(dt->'c'->>e.key)-public._dl_int(e.value)<greatest(1,public._dl_int(dt->'s'->>e.key))
     or not exists(select 1 from jsonb_array_elements(public._dl_cards()) z where z->>'id'=e.key)) then raise exception 'Ces doublons ne sont plus disponibles. Recharge la page.'; end if;
  return query select e.key, public._dl_int(e.value)::int, (select z->>'q' from jsonb_array_elements(public._dl_cards()) z where z->>'id'=e.key limit 1) from jsonb_each_text(p) e;
end $$;

-- 150 doublons = 1 pack (1 doublon = 1, quelle que soit la rareté) ; les doublons en trop sont gardés
create or replace function public.deck_trade(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); x record; pt bigint:=0; c jsonb; k bigint;
begin
  if u is null then return '{"err":"Connecte-toi pour échanger."}'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  for x in select * from public._dl_dups(u,p) loop pt:=pt+x.n; perform public._dl_move(u,x.id,-x.n,false); end loop;
  select data->'c' into c from public.docs where collection='deckcol' and docs.id=u::text;
  pt:=pt+public._dl_int(c->>'_pt'); k:=pt/150;
  c:=c||jsonb_build_object('_pt',pt%150,'_bg',public._dl_int(c->>'_bg')+k);
  update public.docs set data=jsonb_set(data,'{c}',c) where collection='deckcol' and docs.id=u::text;
  return jsonb_build_object('packs',k,'pts',pt%150);
end $$;

-- fusion : 5 doublons de la même rareté = 1 carte au hasard de la rareté au-dessus
create or replace function public.deck_fuse(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); x record; tot int:=0; q0 text; ord text[]:=array['common','uncommon','rare','vrare','ultra','legendary','mythic']; i int; got text; nw boolean;
begin
  if u is null then return '{"err":"Connecte-toi pour fusionner."}'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  for x in select * from public._dl_dups(u,p) loop
    if q0 is null then q0:=x.q; elsif q0<>x.q then raise exception 'Les 5 cartes doivent avoir la même rareté.'; end if;
    tot:=tot+x.n; perform public._dl_move(u,x.id,-x.n,false);
  end loop;
  if tot<>5 then raise exception 'Il faut exactement 5 doublons.'; end if;
  i:=array_position(ord,q0)+1;
  if i<=7 then select z->>'id' into got from jsonb_array_elements(public._dl_cards()) z where z->>'q'=ord[i] order by random() limit 1; end if;
  if got is null then raise exception 'Il n''y a pas encore de carte dans la rareté au-dessus.'; end if;
  select public._dl_int(data->'c'->>got)=0 into nw from public.docs where collection='deckcol' and docs.id=u::text;
  perform public._dl_move(u,got,1,false);
  return jsonb_build_object('id',got,'new',nw);
end $$;

-- ===== profils, vitrines et classements =====
-- compteurs gardés avec la collection : _pk = packs ouverts, _pp = points gagnés (ils ne baissent jamais, même après un échange ou un duel perdu)
-- comptes existants : estimation de départ d'après les cartes possédées (5 cartes = 1 pack, une brillante compte double)
update public.docs d set data=jsonb_set(d.data,'{c}',(d.data->'c')||jsonb_build_object('_pk',z.n/5,'_pp',z.p))
  from (select k.id, coalesce(sum(public._dl_int(e.value)),0)::bigint n,
               coalesce(sum((public._dl_int(e.value)+public._dl_int(k.data->'s'->>e.key))*public._dl_pts(c->>'q')),0)::bigint p
          from public.docs k cross join lateral jsonb_each_text(k.data->'c') e join lateral jsonb_array_elements(public._dl_cards()) c on c->>'id'=e.key
         where k.collection='deckcol' and jsonb_typeof(k.data->'c')='object' group by k.id) z
 where d.collection='deckcol' and d.id=z.id and not (d.data->'c' ? '_pk');

-- les chiffres de tous les joueurs, avec leur rang
create or replace function public._dl_all() returns table(uid uuid, pts bigint, packs bigint, cards bigint, wins bigint, rp bigint, rk bigint, rc bigint, rw bigint) language sql stable security definer set search_path=public as $$
  with k as (select c->>'id' id from jsonb_array_elements(public._dl_cards()) c),
  w as (select case when win='a' then a else b end u, count(*) n from public.duels where not bot and mode='c' and status='done' and win is not null group by 1),
  x as (select u.id uid, public._dl_int(d.data->'c'->>'_pp') pts, public._dl_int(d.data->'c'->>'_pk') packs,
               (select count(*) from k where public._dl_int(d.data->'c'->>k.id)>0) cards, coalesce(w.n,0) wins
          from public.docs d join auth.users u on u.id::text=d.id left join w on w.u=u.id where d.collection='deckcol')
  select x.uid,x.pts,x.packs,x.cards,x.wins, rank() over(order by x.pts desc), rank() over(order by x.packs desc), rank() over(order by x.cards desc), rank() over(order by x.wins desc)
    from x where x.cards>0 or x.packs>0 $$;

create or replace function public.deck_board() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare u uuid:=auth.uid(); t jsonb;
begin
  if u is null then return '{"err":"Connecte-toi pour voir le classement."}'; end if;
  with a as materialized (select * from public._dl_all())
  select jsonb_build_object('n',(select count(*) from a),'me',(select to_jsonb(a) from a where a.uid=u),
    'pts',  (select coalesce(jsonb_agg(public._dl_who(z.uid)||jsonb_build_object('id',z.uid,'v',z.pts,'r',z.rp,'me',z.uid=u) order by z.rp),'[]') from (select * from a where pts>0 order by rp limit 30) z),
    'packs',(select coalesce(jsonb_agg(public._dl_who(z.uid)||jsonb_build_object('id',z.uid,'v',z.packs,'r',z.rk,'me',z.uid=u) order by z.rk),'[]') from (select * from a where packs>0 order by rk limit 30) z),
    'cards',(select coalesce(jsonb_agg(public._dl_who(z.uid)||jsonb_build_object('id',z.uid,'v',z.cards,'r',z.rc,'me',z.uid=u) order by z.rc),'[]') from (select * from a where cards>0 order by rc limit 30) z),
    'wins', (select coalesce(jsonb_agg(public._dl_who(z.uid)||jsonb_build_object('id',z.uid,'v',z.wins,'r',z.rw,'me',z.uid=u) order by z.rw),'[]') from (select * from a where wins>0 order by rw limit 30) z)) into t;
  return t;
end $$;

-- vitrine d'un joueur : ses 3 cartes, sans celles qu'il n'a plus
create or replace function public._dl_vit(p uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id',e.v->>'id','s',(e.v->>'s')='true' and public._dl_int(k.data->'s'->>(e.v->>'id'))>0) order by e.o)
    from public.docs v join public.docs k on k.collection='deckcol' and k.id=v.id cross join lateral jsonb_array_elements(v.data->'v') with ordinality e(v,o)
   where v.collection='deckvit' and v.id=p::text and public._dl_int(k.data->'c'->>(e.v->>'id'))>0),'[]'::jsonb) $$;

create or replace function public.deck_showcase(p_cards jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid();
begin
  if u is null then return '{"err":"Connecte-toi pour créer ta vitrine."}'; end if;
  if jsonb_typeof(p_cards) is distinct from 'array' or jsonb_array_length(p_cards)>3 or (select count(distinct e->>'id')<>count(*) from jsonb_array_elements(p_cards) e)
     or (jsonb_array_length(p_cards)>0 and exists(select 1 from jsonb_array_elements(p_cards) e where not public._dl_okstake(u,jsonb_build_array(jsonb_build_object('id',e->>'id','s',(e->>'s')='true')))))
     then return '{"err":"Choisis jusqu''à 3 cartes différentes de ta collection."}'; end if;
  insert into public.docs(collection,id,data,updated_at) values('deckvit',u::text,jsonb_build_object('v',(select coalesce(jsonb_agg(jsonb_build_object('id',e->>'id','s',(e->>'s')='true')),'[]') from jsonb_array_elements(p_cards) e)),now())
    on conflict (collection,id) do update set data=excluded.data,updated_at=now();
  return jsonb_build_object('v',public._dl_vit(u));
end $$;

-- ma vitrine + celles des autres joueurs (les plus récentes d'abord)
create or replace function public.deck_showcases() returns jsonb language sql stable security definer set search_path=public as $$
  select case when auth.uid() is null then '{"err":"Connecte-toi pour voir les vitrines."}'::jsonb else jsonb_build_object('mine',public._dl_vit(auth.uid()),
    'all',(select coalesce(jsonb_agg(public._dl_who(z.id)||jsonb_build_object('id',z.id,'v',z.v) order by z.t desc),'[]') from
      (select u.id, x.updated_at t, public._dl_vit(u.id) v from public.docs x join auth.users u on u.id::text=x.id where x.collection='deckvit' and u.id<>auth.uid() order by x.updated_at desc limit 60) z where z.v<>'[]'::jsonb)) end $$;

create or replace function public.deck_profile(p_uid uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare a record; d jsonb;
begin
  if auth.uid() is null then return '{"err":"Connecte-toi pour voir les profils."}'; end if;
  select * into a from public._dl_all() where uid=p_uid;
  if not found then return '{"err":"Ce joueur n''a pas encore de collection."}'; end if;
  select data into d from public.docs where collection='deckcol' and id=p_uid::text;
  return public._dl_who(p_uid)||jsonb_build_object('id',p_uid,'st',to_jsonb(a)-'uid','n_all',(select count(*) from public._dl_all()),'vit',public._dl_vit(p_uid),'hist',public._dl_hist(p_uid),
    'lost',(select count(*) from public.duels where not bot and mode='c' and status='done' and ((a.uid=duels.a and win='b') or (a.uid=duels.b and win='a'))),
    'x',jsonb_build_object('sr',public._dl_int(d->'c'->>'_sr'),'rb',public._dl_int(d->'c'->>'_rb'),'gp',public._dl_int(d->'c'->>'_gp'),   -- record de série (jours), rainbow, god packs
      'sn',case when public._dl_int(d->'c'->>'_sd')>=floor(extract(epoch from now() at time zone 'Europe/Paris')/86400)-1 and d->'c' ? '_ss' then public._dl_int(d->'c'->>'_sd')-public._dl_int(d->'c'->>'_ss')+1 else 0 end),
    'shiny',(select coalesce(sum(public._dl_int(e.value)),0) from jsonb_each_text(coalesce(d->'s','{}')) e),
    'by',(select jsonb_object_agg(z.q,jsonb_build_array(z.o,z.t)) from (select c->>'q' q, count(*) filter (where public._dl_int(d->'c'->>(c->>'id'))>0) o, count(*) t from jsonb_array_elements(public._dl_cards()) c group by 1) z));
end $$;

-- un navigateur resté sur une ancienne version ne peut plus écraser la collection après un duel, un échange ou une correction d'admin
create or replace function public.deck_set(p_data jsonb) returns boolean language plpgsql security definer set search_path=public as $$
declare old jsonb;
begin
  if auth.uid() is null then return false; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 60000 then return false; end if;
  select data->'c' into old from public.docs where collection='deckcol' and id=auth.uid()::text for update;
  if public._dl_int(old->>'_adm')>public._dl_int(p_data->'c'->>'_adm') then return false; end if;
  if old ? '_pk' then   -- les compteurs du classement ne peuvent pas baisser
    p_data:=jsonb_set(p_data,'{c}',coalesce(p_data->'c','{}')||jsonb_build_object('_pk',greatest(public._dl_int(old->>'_pk'),public._dl_int(p_data->'c'->>'_pk')),'_pp',greatest(public._dl_int(old->>'_pp'),public._dl_int(p_data->'c'->>'_pp')))
      ||(select coalesce(jsonb_object_agg(k,greatest(public._dl_int(old->>k),public._dl_int(p_data->'c'->>k))),'{}') from unnest(array['_sr','_sd','_ss','_rb','_gp']) k where old ? k or p_data->'c' ? k));
  end if;
  insert into public.docs(collection, id, data, updated_at)
    values ('deckcol', auth.uid()::text, jsonb_build_object('c', coalesce(p_data->'c','{}'::jsonb), 's', coalesce(p_data->'s','{}'::jsonb), 't', coalesce(p_data->'t','{}'::jsonb), 'uid', auth.uid()::text), now())
  on conflict (collection, id) do update set data = excluded.data, updated_at = now();
  return true;
end $$;

-- ===== droits : seules les fonctions du site sont ouvertes, et uniquement aux comptes connectés =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s, p.proname n from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
    where ns.nspname='public' and (p.proname like '\_dl\_%' or p.proname in ('duel_open','duel_join','duel_lobby','duel_cards','duel_ping','duel_state','duel_move','duel_quit','duel_home','deck_board','deck_profile','deck_showcase','deck_showcases','deck_trade','deck_fuse')) loop
    execute 'revoke all on function '||f.s||' from public, anon, authenticated';
    if f.n not like '\_dl\_%' then execute 'grant execute on function '||f.s||' to authenticated'; end if;
  end loop; end $$;
grant execute on function public.deck_set(jsonb) to authenticated;

-- échange automatique : dès 150 doublons (brillantes et 1er exemplaire exclus), 150 doublons au hasard sont retirés contre 1 pack
create or replace function public.deck_trade_auto() returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); c jsonb; s jsonb; pt bigint; tot bigint; k bigint; need bigint; x record;
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  select data->'c', coalesce(data->'s','{}') into c, s from public.docs where collection='deckcol' and id=u::text;
  if c is null then return jsonb_build_object('packs',0); end if;
  select coalesce(sum(public._dl_int(e.value)-greatest(1,public._dl_int(s->>e.key))),0) into tot from jsonb_each_text(c) e
    where e.key !~ '^_' and public._dl_int(e.value)-greatest(1,public._dl_int(s->>e.key))>0 and exists(select 1 from jsonb_array_elements(public._dl_cards()) z where z->>'id'=e.key);
  pt:=public._dl_int(c->>'_pt'); k:=(tot+pt)/150;
  if k<1 then return jsonb_build_object('packs',0); end if;
  need:=k*150-pt;
  for x in select id, count(*)::int n from (
      select e.key id from jsonb_each_text(c) e, generate_series(1,greatest(0,public._dl_int(e.value)-greatest(1,public._dl_int(s->>e.key))))
       where e.key !~ '^_' and exists(select 1 from jsonb_array_elements(public._dl_cards()) z where z->>'id'=e.key)
       order by random() limit need) q group by id loop
    perform public._dl_move(u,x.id,-x.n,false);
  end loop;
  select data->'c' into c from public.docs where collection='deckcol' and id=u::text;
  c:=c||jsonb_build_object('_pt',0,'_bg',public._dl_int(c->>'_bg')+k);
  update public.docs set data=jsonb_set(data,'{c}',c) where collection='deckcol' and id=u::text;
  return jsonb_build_object('packs',k);
end $$;
revoke all on function public.deck_trade_auto() from public, anon;
grant execute on function public.deck_trade_auto() to authenticated;
