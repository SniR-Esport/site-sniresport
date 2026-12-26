-- SniRDecks > onglet « Test » : duels entre joueurs (cartes en jeu), échange de doublons contre des packs, fusion.
-- À coller dans Supabase > SQL Editor > Run (une seule fois ; peut être relancé sans risque, les duels sont conservés).
-- Tout se décide ici, sur le serveur : questions, réponses, temps, gagnant et transfert des cartes.

create table if not exists public.duels(
  id uuid primary key default gen_random_uuid(),
  code text unique,
  a uuid not null, b uuid, inv uuid, bot boolean not null default false,
  game text not null, stake int not null default 0 check (stake in (0,1,3)),
  status text not null default 'wait',          -- wait | play | pick | done | cancel
  sec jsonb not null default '{}'::jsonb,       -- manche en cours (réponse et coups : jamais envoyés tels quels)
  hist jsonb not null default '[]'::jsonb,      -- manches terminées
  sa int not null default 0, sb int not null default 0,
  win text, why text, taken jsonb, pick_dl timestamptz,
  created_at timestamptz not null default now(), upd timestamptz not null default now());
create index if not exists duels_a on public.duels(a, status);
create index if not exists duels_b on public.duels(b, status);
alter table public.duels enable row level security;   -- aucune règle : personne ne lit la table directement
revoke all on public.duels from anon, authenticated;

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
  c:=jsonb_set(c,'{_adm}',to_jsonb(greatest(nw,public._dl_int(c->>'_adm')+1)));   -- les navigateurs remplacent alors leur copie
  update public.docs set data=d||jsonb_build_object('c',c,'s',s,'t',t), updated_at=now() where collection='deckcol' and id=p::text;
end $$;

create or replace function public._dl_countries() returns table(k text, n text, cap text) language sql immutable set search_path=public as $$ values
('fr','France','Paris'),('be','Belgique','Bruxelles'),('ch','Suisse','Berne'),('de','Allemagne','Berlin'),('es','Espagne','Madrid'),('pt','Portugal','Lisbonne'),('it','Italie','Rome'),('gb','Royaume-Uni','Londres'),('ie','Irlande','Dublin'),('nl','Pays-Bas','Amsterdam'),
('lu','Luxembourg','Luxembourg'),('dk','Danemark','Copenhague'),('se','Suède','Stockholm'),('no','Norvège','Oslo'),('fi','Finlande','Helsinki'),('is','Islande','Reykjavik'),('pl','Pologne','Varsovie'),('cz','Tchéquie','Prague'),('sk','Slovaquie','Bratislava'),('at','Autriche','Vienne'),
('hu','Hongrie','Budapest'),('ro','Roumanie','Bucarest'),('bg','Bulgarie','Sofia'),('gr','Grèce','Athènes'),('hr','Croatie','Zagreb'),('si','Slovénie','Ljubljana'),('rs','Serbie','Belgrade'),('ba','Bosnie-Herzégovine','Sarajevo'),('al','Albanie','Tirana'),('mk','Macédoine du Nord','Skopje'),
('ee','Estonie','Tallinn'),('lv','Lettonie','Riga'),('lt','Lituanie','Vilnius'),('ua','Ukraine','Kyiv'),('md','Moldavie','Chisinau'),('mt','Malte','La Valette'),('cy','Chypre','Nicosie'),('tr','Turquie','Ankara'),('ge','Géorgie','Tbilissi'),('am','Arménie','Erevan'),
('ma','Maroc','Rabat'),('dz','Algérie','Alger'),('tn','Tunisie','Tunis'),('eg','Égypte','Le Caire'),('sn','Sénégal','Dakar'),('ci','Côte d''Ivoire','Yamoussoukro'),('cm','Cameroun','Yaoundé'),('ng','Nigeria','Abuja'),('gh','Ghana','Accra'),('ml','Mali','Bamako'),
('ke','Kenya','Nairobi'),('et','Éthiopie','Addis-Abeba'),('mg','Madagascar','Antananarivo'),('ao','Angola','Luanda'),('mz','Mozambique','Maputo'),('ga','Gabon','Libreville'),('us','États-Unis','Washington'),('ca','Canada','Ottawa'),('mx','Mexique','Mexico'),('br','Brésil','Brasilia'),
('ar','Argentine','Buenos Aires'),('cl','Chili','Santiago'),('pe','Pérou','Lima'),('co','Colombie','Bogota'),('uy','Uruguay','Montevideo'),('py','Paraguay','Asuncion'),('ec','Équateur','Quito'),('ve','Venezuela','Caracas'),('cu','Cuba','La Havane'),('jm','Jamaïque','Kingston'),
('ht','Haïti','Port-au-Prince'),('cr','Costa Rica','San José'),('pa','Panama','Panama'),('jp','Japon','Tokyo'),('cn','Chine','Pékin'),('kr','Corée du Sud','Séoul'),('in','Inde','New Delhi'),('th','Thaïlande','Bangkok'),('vn','Viêt Nam','Hanoï'),('id','Indonésie','Jakarta'),
('my','Malaisie','Kuala Lumpur'),('ph','Philippines','Manille'),('np','Népal','Katmandou'),('mn','Mongolie','Oulan-Bator'),('kz','Kazakhstan','Astana'),('sa','Arabie saoudite','Riyad'),('ae','Émirats arabes unis','Abou Dabi'),('qa','Qatar','Doha'),('lb','Liban','Beyrouth'),('jo','Jordanie','Amman'),
('au','Australie','Canberra'),('nz','Nouvelle-Zélande','Wellington'),('fj','Fidji','Suva') $$;

-- prépare la manche suivante
create or replace function public._dl_next(d public.duels, wait_ms int) returns jsonb language plpgsql volatile set search_path=public as $$
declare r int := coalesce((d.sec->>'r')::int,0)+1; q jsonb := '{}'; ans text; lim int := 20000; x record; o jsonb; v int; a int; b int; op int; arr int[]; now_ bigint := public._dl_ms(clock_timestamp()); mb text; tb int; ub jsonb; ua jsonb; seen jsonb := coalesce(d.sec->'seen','[]');
begin
  ua:=coalesce(d.sec->'ua','[]'); ub:=coalesce(d.sec->'ub','[]');
  if d.game in ('pays','capitale') then
    lim:=12000;
    select * into x from public._dl_countries() c where not seen ? c.k and (d.game='pays' or c.n<>c.cap) order by random() limit 1;
    seen:=seen||to_jsonb(x.k);
    select jsonb_agg(z.n order by z.o) into o from (select y.n, random() o from (select x.n union all (select c.n from public._dl_countries() c where c.k<>x.k order by random() limit 3)) y) z;
    select (i-1)::text into ans from jsonb_array_elements_text(o) with ordinality e(t,i) where t=x.n;
    q:=case when d.game='pays' then jsonb_build_object('f',x.k,'o',o) else jsonb_build_object('t',x.cap,'o',o) end;
  elsif d.game='calcul' then
    lim:=12000; op:=floor(random()*3);
    if op=0 then a:=12+floor(random()*80); b:=11+floor(random()*80); v:=a+b; q:=jsonb_build_object('t',a||' + '||b);
    elsif op=1 then a:=40+floor(random()*60); b:=11+floor(random()*29); v:=a-b; q:=jsonb_build_object('t',a||' − '||b);
    else a:=3+floor(random()*10); b:=4+floor(random()*12); v:=a*b; q:=jsonb_build_object('t',a||' × '||b); end if;
    select array_agg(z) into arr from (select w z from (select v w union all (select v+k from unnest(array[-10,-3,-2,-1,1,2,3,10]) k where v+k>=0 order by random() limit 3)) y order by random()) z2;
    ans:=(array_position(arr,v)-1)::text; q:=q||jsonb_build_object('o',to_jsonb(arr));
  elsif d.game='nombre' then ans:=(1+floor(random()*100)::int)::text;
  elsif d.game='bataille' and (r-1)%5=0 then ua:='[]'; ub:='[]';
  end if;
  if d.bot then
    tb:=2500+floor(random()*5000);
    if d.game in ('pays','capitale','calcul') then mb:=case when random()<.55 then ans else floor(random()*4)::int::text end;
    elsif d.game='chifoumi' then mb:=(array['p','f','c'])[1+floor(random()*3)::int];
    elsif d.game='nombre' then mb:=(15+floor(random()*70)::int)::text;
    elsif d.game='penalty' then mb:=(array['g','c','d'])[1+floor(random()*3)::int]||(array['g','c','d'])[1+floor(random()*3)::int];
    else select i::text into mb from generate_series(1,5) i where not ub @> to_jsonb(i) order by random() limit 1; end if;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('r',r,'q',q,'ans',ans,'t0',now_+wait_ms,'dl',now_+wait_ms+lim,'lim',lim,'ua',ua,'ub',ub,'seen',seen,'mb',mb,'tb',tb,'xa',coalesce((d.sec->>'xa')::int,0),'xb',coalesce((d.sec->>'xb')::int,0)));
end $$;

-- fin de partie
create or replace function public._dl_end(d public.duels, w text, y text) returns public.duels language plpgsql security definer set search_path=public as $$
declare av bigint;
begin
  d.win:=w; d.why:=y; d.upd:=now(); d.status:='done';
  if w is not null and d.stake>0 and not d.bot then
    av:=public._dl_total(case when w='a' then d.b else d.a end);
    if av>0 then d.status:='pick'; d.pick_dl:=now()+interval '10 minutes'; end if;
  end if;
  return d;
end $$;

-- fait avancer un duel : coups joués, temps écoulé, choix automatique. À appeler avec la ligne verrouillée.
create or replace function public._dl_tick(p uuid) returns public.duels language plpgsql security definer set search_path=public as $$
declare d public.duels; s jsonb; ma text; mb text; pa int:=0; pb int:=0; now_ bigint; r int; lim numeric; fin boolean:=false; xa int; xb int; l uuid; g uuid; k int; it jsonb; tk jsonb:='[]'; ta text; tb text;
begin
  select * into d from public.duels where id=p for update;
  if not found then return null; end if;
  now_:=public._dl_ms(clock_timestamp());
  if d.status='wait' and d.created_at<now()-interval '30 minutes' then d.status:='cancel'; d.why:='expire'; d.upd:=now();
  elsif d.status='pick' and d.pick_dl<now() then
    l:=case when d.win='a' then d.b else d.a end; g:=case when d.win='a' then d.a else d.b end;
    perform pg_advisory_xact_lock(hashtext(least(l,g)::text)); perform pg_advisory_xact_lock(hashtext(greatest(l,g)::text));
    for k in 1..least(d.stake,public._dl_total(l)::int) loop
      select jsonb_build_object('id',e.key,'s',public._dl_int(dd.data->'s'->>e.key)>=public._dl_int(e.value)) into it
        from public.docs dd, jsonb_each_text(dd.data->'c') e where dd.collection='deckcol' and dd.id=l::text and public._dl_int(e.value)>0
         and exists(select 1 from jsonb_array_elements(public._dl_cards()) z where z->>'id'=e.key) order by random() limit 1;
      perform public._dl_move(l,it->>'id',-1,(it->>'s')::boolean); perform public._dl_move(g,it->>'id',1,(it->>'s')::boolean); tk:=tk||it;
    end loop;
    d.taken:=tk; d.status:='done'; d.why:=coalesce(d.why,'')||' auto'; d.upd:=now();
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
      fin:=case when d.game in ('chifoumi','nombre') then greatest(d.sa,d.sb)>=3 when d.game='penalty' then r>=5 and d.sa<>d.sb when d.game='bataille' then r%5=0 and d.sa<>d.sb else r>=7 and d.sa<>d.sb end;
      if fin or r>=15 then d:=public._dl_end(d,case when d.sa>d.sb then 'a' when d.sb>d.sa then 'b' end,'score');
      else d.sec:=public._dl_next(d,case when d.game in ('pays','capitale','calcul') then 2600 else 3000 end); end if;
    end if;
  else return d; end if;
  update public.duels set status=d.status,why=d.why,win=d.win,sec=d.sec,hist=d.hist,sa=d.sa,sb=d.sb,taken=d.taken,pick_dl=d.pick_dl,upd=d.upd where id=d.id;
  return d;
end $$;

-- ce que le joueur a le droit de voir (jamais la réponse ni le coup adverse avant la fin de la manche)
create or replace function public._dl_view(d public.duels, u uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare me text:=case when d.a=u then 'a' else 'b' end; o jsonb; s jsonb:=d.sec; lo uuid;
begin
  o:=jsonb_build_object('id',d.id,'code',d.code,'game',d.game,'stake',d.stake,'status',d.status,'bot',d.bot,'me',me,'why',d.why,'win',d.win,'now',public._dl_ms(clock_timestamp()),
    'sme',case when me='a' then d.sa else d.sb end,'sop',case when me='a' then d.sb else d.sa end,'taken',d.taken,
    'p',public._dl_who(u),'inv',case when d.inv is not null then public._dl_who(d.inv) end,
    'op',case when d.bot then jsonb_build_object('n','SniR Bot') when me='a' and d.b is not null then public._dl_who(d.b) when me='b' then public._dl_who(d.a) end,
    'hist',(select coalesce(jsonb_agg(jsonb_build_object('r',h->'r','q',h->'q','ans',h->'ans','me',h->me,'op',h->case when me='a' then 'b' else 'a' end,'pme',h->('p'||me),'pop',h->case when me='a' then 'pb' else 'pa' end)),'[]'::jsonb) from jsonb_array_elements(d.hist) h));
  if d.status='play' then
    o:=o||jsonb_build_object('rd',jsonb_build_object('r',s->'r','t0',s->'t0','dl',s->'dl','lim',s->'lim',
      'q',case when public._dl_ms(clock_timestamp())>=(s->>'t0')::bigint-250 then s->'q' end,   -- la question n'est envoyée qu'au départ de la manche
      'mine',s->('m'||me),'opok',case when d.bot then false else s ? case when me='a' then 'mb' else 'ma' end end,'used',s->('u'||me),'opused',s->case when me='a' then 'ub' else 'ua' end));
  elsif d.status='pick' then
    o:=o||jsonb_build_object('pick_dl',public._dl_ms(d.pick_dl));
    if d.win=me then lo:=case when me='a' then d.b else d.a end;
      o:=o||jsonb_build_object('need',least(d.stake,public._dl_total(lo)),'cards',(select jsonb_build_object('c',(select coalesce(jsonb_object_agg(e.key,e.value),'{}') from jsonb_each(data->'c') e where e.key !~ '^_'),'s',coalesce(data->'s','{}')) from public.docs where collection='deckcol' and id=lo::text)); end if;
  end if;
  return o;
end $$;

-- duel en cours d'un joueur (après mise à jour)
create or replace function public._dl_live(u uuid, only_stake boolean default false) returns uuid language plpgsql security definer set search_path=public as $$
declare x record; d public.duels;
begin
  for x in select id from public.duels where (a=u or b=u) and status in ('play','pick') order by created_at loop
    d:=public._dl_tick(x.id);
    if d.status in ('play','pick') and (not only_stake or (d.stake>0 and not d.bot)) then return d.id; end if;
  end loop;
  return null;
end $$;

-- ===== fonctions appelées par le site =====
create or replace function public.duel_create(p_game text, p_stake int, p_to uuid default null, p_bot boolean default false) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); d public.duels; cd text; al text:='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if u is null then return '{"err":"Connecte-toi pour jouer."}'; end if;
  if p_game not in ('chifoumi','pays','capitale','calcul','nombre','penalty','bataille') or p_stake is null or p_stake not in (0,1,3) then return '{"err":"Choix invalide."}'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  if public._dl_live(u) is not null then return '{"err":"Tu as déjà un duel en cours."}'; end if;
  if p_bot then p_stake:=0; p_to:=null; end if;
  if p_stake>0 and public._dl_total(u)<p_stake then return '{"err":"Tu n''as pas assez de cartes pour cette mise."}'; end if;
  if p_to is not null and (p_to=u or not exists(select 1 from public.duels where not bot and ((a=u and b=p_to) or (b=u and a=p_to)))) then return '{"err":"Tu peux inviter directement seulement les joueurs que tu as déjà affrontés."}'; end if;
  update public.duels set status='cancel', why='remplace', upd=now() where a=u and status='wait';
  loop
    select string_agg(substr(al,1+floor(random()*length(al))::int,1),'') into cd from generate_series(1,5);
    exit when not exists(select 1 from public.duels where code=cd);
  end loop;
  insert into public.duels(code,a,inv,bot,game,stake) values(cd,u,p_to,p_bot,p_game,p_stake) returning * into d;
  if p_bot then d.sec:=public._dl_next(d,3500); d.status:='play'; update public.duels set sec=d.sec,status='play' where id=d.id; end if;
  return public._dl_view(d,u);
end $$;

create or replace function public.duel_peek(p_code text) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.duels; u uuid:=auth.uid();
begin
  if u is null then return '{"err":"Connecte-toi pour jouer."}'; end if;
  select * into d from public.duels where code=upper(trim(p_code));
  if not found or (d.inv is not null and u not in (d.inv,d.a)) then return '{"err":"Aucun duel avec ce code."}'; end if;
  if d.a=u or d.b=u then return jsonb_build_object('mine',d.id); end if;
  if d.status='wait' then d:=public._dl_tick(d.id); end if;
  if d.status<>'wait' then return '{"err":"Ce duel est terminé ou a déjà commencé."}'; end if;
  return jsonb_build_object('code',d.code,'game',d.game,'stake',d.stake,'from',public._dl_who(d.a),'here',d.upd>now()-interval '15 seconds');
end $$;

create or replace function public.duel_join(p_code text, p_stake int) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.duels; u uuid:=auth.uid(); v jsonb;
begin
  v:=public.duel_peek(p_code); if v ? 'err' or v ? 'mine' then return v; end if;
  select * into d from public.duels where code=v->>'code';
  perform pg_advisory_xact_lock(hashtext(least(d.a,u)::text)); perform pg_advisory_xact_lock(hashtext(greatest(d.a,u)::text));
  select * into d from public.duels where id=d.id for update;
  if d.status<>'wait' then return '{"err":"Ce duel a déjà commencé."}'; end if;
  if d.upd<now()-interval '15 seconds' then return '{"err":"Ton adversaire a quitté la page d''attente. Demande-lui d''y revenir."}'; end if;   -- personne ne perd de cartes sans être là
  if d.stake is distinct from p_stake then return '{"err":"La mise a changé, recharge la page."}'; end if;   -- on n'accepte que la mise affichée
  if public._dl_live(u) is not null then return '{"err":"Tu as déjà un duel en cours."}'; end if;
  if public._dl_live(d.a) is not null then return '{"err":"Ton adversaire est déjà en duel."}'; end if;
  if d.stake>0 and public._dl_total(u)<d.stake then return '{"err":"Tu n''as pas assez de cartes pour cette mise."}'; end if;
  if d.stake>0 and public._dl_total(d.a)<d.stake then return '{"err":"Ton adversaire n''a plus assez de cartes pour cette mise."}'; end if;
  update public.duels set status='cancel', why='remplace', upd=now() where a=u and status='wait';
  d.b:=u; d.sec:=public._dl_next(d,5000);
  update public.duels set b=u,status='play',sec=d.sec,upd=now() where id=d.id returning * into d;
  return public._dl_view(d,u);
end $$;

create or replace function public.duel_state(p_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.duels; u uuid:=auth.uid();
begin
  if u is null or not exists(select 1 from public.duels where id=p_id and (a=u or b=u)) then return '{"err":"Duel introuvable."}'; end if;
  update public.duels set upd=now() where id=p_id and a=u and status='wait';   -- le créateur attend bien devant sa page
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
  if d.status='wait' and (d.a=u or d.inv=u) then update public.duels set status='cancel',why='annule',upd=now() where id=p_id; return '{"ok":true}'; end if;
  if not coalesce(d.a=u or d.b=u,false) then return '{"err":"Duel introuvable."}'; end if;
  d:=public._dl_tick(p_id);
  if d.status='play' then
    d:=public._dl_end(d,case when d.a=u then 'b' else 'a' end,'abandon');
    update public.duels set status=d.status,win=d.win,why=d.why,pick_dl=d.pick_dl,upd=now() where id=p_id;
  end if;
  return public._dl_view(d,u);
end $$;

-- le gagnant prend ses cartes. p_cards : [{"id":"…","s":true|false}, …]
create or replace function public.duel_pick(p_id uuid, p_cards jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.duels; u uuid:=auth.uid(); l uuid; it jsonb; nd int; dt jsonb; tk jsonb:='[]'; sh boolean;
begin
  if u is null or not exists(select 1 from public.duels where id=p_id and (a=u or b=u)) then return '{"err":"Duel introuvable."}'; end if;
  d:=public._dl_tick(p_id);
  if d.status<>'pick' or d.win<>(case when d.a=u then 'a' else 'b' end) then return public._dl_view(d,u); end if;
  l:=case when d.a=u then d.b else d.a end;
  perform pg_advisory_xact_lock(hashtext(least(l,u)::text)); perform pg_advisory_xact_lock(hashtext(greatest(l,u)::text));
  nd:=least(d.stake,public._dl_total(l));
  if jsonb_typeof(p_cards)<>'array' or jsonb_array_length(p_cards)<>nd then return jsonb_build_object('err','Choisis exactement '||nd||' carte(s).'); end if;
  for it in select * from jsonb_array_elements(p_cards) loop
    sh:=coalesce((it->>'s')::boolean,false);
    select data into dt from public.docs where collection='deckcol' and id=l::text for update;
    if coalesce(it->>'id','') !~ '^[^_]' or not exists(select 1 from jsonb_array_elements(public._dl_cards()) z where z->>'id'=it->>'id')
       or (sh and public._dl_int(dt->'s'->>(it->>'id'))<1) or (not sh and public._dl_int(dt->'c'->>(it->>'id'))-public._dl_int(dt->'s'->>(it->>'id'))<1) then raise exception 'Carte indisponible, recommence ton choix.'; end if;
    perform public._dl_move(l,it->>'id',-1,sh); perform public._dl_move(u,it->>'id',1,sh);
    tk:=tk||jsonb_build_object('id',it->>'id','s',sh);
  end loop;
  update public.duels set taken=tk,status='done',upd=now() where id=p_id returning * into d;
  return public._dl_view(d,u);
end $$;

-- accueil : duel en cours, invitations, adversaires, historique, classement
create or replace function public.duel_home() returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); lv uuid; x record;
begin
  if u is null then return '{"err":"Connecte-toi pour jouer."}'; end if;
  lv:=public._dl_live(u);
  for x in select id from public.duels where status='wait' and (a=u or inv=u) and created_at<now()-interval '30 minutes' loop perform public._dl_tick(x.id); end loop;
  return jsonb_build_object('live',lv,'total',public._dl_total(u),
    'wait',(select jsonb_build_object('id',id,'code',code) from public.duels where a=u and status='wait' limit 1),
    'inv',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'code',code,'game',game,'stake',stake,'from',public._dl_who(a)) order by created_at desc),'[]') from public.duels where inv=u and status='wait'),
    'ops',(select coalesce(jsonb_agg(public._dl_who(z.o)||jsonb_build_object('id',z.o,'w',z.w,'l',z.l) order by z.m desc),'[]') from
       (select case when a=u then b else a end o, max(created_at) m, count(*) filter (where win=case when a=u then 'a' else 'b' end) w, count(*) filter (where win=case when a=u then 'b' else 'a' end) l
          from public.duels where not bot and b is not null and (a=u or b=u) group by 1 order by 2 desc limit 12) z),
    'hist',(select coalesce(jsonb_agg(z.j order by z.upd desc),'[]') from (select upd, jsonb_build_object('game',game,'stake',stake,'r',case when win is null then 'n' when win=case when a=u then 'a' else 'b' end then 'w' else 'l' end,
        'sme',case when a=u then sa else sb end,'sop',case when a=u then sb else sa end,'op',public._dl_name(case when a=u then b else a end),'taken',taken,'at',public._dl_ms(upd)) j
        from public.duels where not bot and status='done' and (a=u or b=u) order by upd desc limit 10) z),
    'top',(select coalesce(jsonb_agg(public._dl_who(z.p)||jsonb_build_object('w',z.w,'l',z.l,'k',z.k,'me',z.p=u) order by z.w desc, z.l),'[]') from
       (select p, count(*) filter (where ok) w, count(*) filter (where not ok) l, coalesce(sum(case when ok then jsonb_array_length(coalesce(taken,'[]')) else 0 end),0) k from
          (select a p, win='a' ok, taken from public.duels where not bot and stake>0 and status in ('done','pick') and win is not null union all select b, win='b', taken from public.duels where not bot and stake>0 and status in ('done','pick') and win is not null) y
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

-- 25 points = 1 pack ; les points en trop sont gardés
create or replace function public.deck_trade(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); x record; pt bigint:=0; c jsonb; k bigint;
begin
  if u is null then return '{"err":"Connecte-toi pour échanger."}'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  for x in select * from public._dl_dups(u,p) loop pt:=pt+x.n*public._dl_pts(x.q); perform public._dl_move(u,x.id,-x.n,false); end loop;
  select data->'c' into c from public.docs where collection='deckcol' and docs.id=u::text;
  pt:=pt+public._dl_int(c->>'_pt'); k:=pt/25;
  c:=c||jsonb_build_object('_pt',pt%25,'_bg',public._dl_int(c->>'_bg')+k);
  update public.docs set data=jsonb_set(data,'{c}',c) where collection='deckcol' and docs.id=u::text;
  return jsonb_build_object('packs',k,'pts',pt%25);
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

-- un navigateur resté sur une ancienne version ne peut plus écraser la collection après un duel, un échange ou une correction d'admin
create or replace function public.deck_set(p_data jsonb) returns boolean language plpgsql security definer set search_path=public as $$
declare old jsonb;
begin
  if auth.uid() is null then return false; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 60000 then return false; end if;
  select data->'c' into old from public.docs where collection='deckcol' and id=auth.uid()::text for update;
  if public._dl_int(old->>'_adm')>public._dl_int(p_data->'c'->>'_adm') then return false; end if;
  insert into public.docs(collection, id, data, updated_at)
    values ('deckcol', auth.uid()::text, jsonb_build_object('c', coalesce(p_data->'c','{}'::jsonb), 's', coalesce(p_data->'s','{}'::jsonb), 't', coalesce(p_data->'t','{}'::jsonb), 'uid', auth.uid()::text), now())
  on conflict (collection, id) do update set data = excluded.data, updated_at = now();
  return true;
end $$;

-- ===== droits : seules les fonctions du site sont ouvertes, et uniquement aux comptes connectés =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s, p.proname n from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
    where ns.nspname='public' and (p.proname like '\_dl\_%' or p.proname in ('duel_create','duel_peek','duel_join','duel_state','duel_move','duel_quit','duel_pick','duel_home','deck_trade','deck_fuse')) loop
    execute 'revoke all on function '||f.s||' from public, anon, authenticated';
    if f.n not like '\_dl\_%' then execute 'grant execute on function '||f.s||' to authenticated'; end if;
  end loop; end $$;
grant execute on function public.deck_set(jsonb) to authenticated;
