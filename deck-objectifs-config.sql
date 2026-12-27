-- Objectifs réglables depuis l'espace privé (Paramètres > Objectifs) : réglages dans public.docs, collection 'sniredecks', id 'objectifs'.
-- Sans réglage enregistré, les valeurs d'origine s'appliquent.

-- BLOC A
create or replace function public._dq_cfg() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce((select data from public.docs where collection='sniredecks' and id='objectifs'),'{}'::jsonb) $$;

-- BLOC B : quêtes
create or replace function public._dq_list(u uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare day text:=public._dq_day(); doc jsonb:=public._dq_doc(u); cfg jsonb:=public._dq_cfg(); fam text[]; fm text; out jsonb:='[]'; cat text; duelv text; won int; played int; q jsonb; nq int; g int; r int; s text;
begin
  nq:=least(6,greatest(1,coalesce(nullif(public._dl_int(cfg->>'n'),0),3)));
  select array_agg(x.f order by x.h) into fam from (select f, hashtext(f||u::text||day) h from unnest(array['open5','duel','sr','cat','shiny','newc']) f
    where coalesce(cfg->'q'->f->>'on','1') not in ('0','false') order by 2 limit nq) x;
  if fam is null then return '[]'::jsonb; end if;
  select z->>'n' into cat from jsonb_array_elements(coalesce((select data->'cats' from public.docs where collection='sniredecks' and id='config'),'[]')) z
    where exists(select 1 from jsonb_array_elements(public._dl_cards()) c where c->>'cat'=z->>'n' and coalesce(c->>'h','0') not in ('1','true')) order by hashtext((z->>'n')||u::text||day) limit 1;
  duelv:=case when hashtext('dv'||u::text||day)%2=0 then 'win' else 'play' end;
  select count(*) into played from public.duels where status='done' and (a=u or b=u) and (upd at time zone 'Europe/Paris')::date=(now() at time zone 'Europe/Paris')::date;
  select count(*) into won from public.duels where status='done' and ((a=u and win='a') or (b=u and win='b')) and (upd at time zone 'Europe/Paris')::date=(now() at time zone 'Europe/Paris')::date;
  foreach fm in array fam loop
    g:=least(99,coalesce(nullif(public._dl_int(cfg->'q'->fm->>'g'),0),case fm when 'open5' then 5 when 'newc' then 3 else 1 end));
    r:=least(20,greatest(1,coalesce(nullif(public._dl_int(cfg->'q'->fm->>'r'),0),1)));
    s:=case when g>1 then 's' else '' end;
    q:=case fm
      when 'open5' then jsonb_build_object('id','open5','t','Ouvrir '||g||' deck'||s,'v',least(g,public._dl_int(doc->>'decks')))
      when 'duel' then case when duelv='win' then jsonb_build_object('id','duel','t','Gagner '||g||' duel'||s,'v',least(g,won)) else jsonb_build_object('id','duel','t','Jouer '||g||' duel'||s,'v',least(g,played)) end
      when 'sr' then jsonb_build_object('id','sr','t','Obtenir '||g||' carte'||s||' Super rare ou plus','v',least(g,public._dl_int(doc->>'sr')))
      when 'cat' then jsonb_build_object('id','cat','t','Obtenir '||g||' carte'||s||' de la catégorie « '||coalesce(cat,'—')||' »','v',least(g,public._dl_int(doc->'cats'->>coalesce(cat,'—'))))
      when 'shiny' then jsonb_build_object('id','shiny','t','Obtenir '||g||' carte'||s||' brillante'||s,'v',least(g,public._dl_int(doc->>'shiny')))
      else jsonb_build_object('id','newc','t','Obtenir '||g||' nouvelle'||s||' carte'||s,'v',least(g,public._dl_int(doc->>'newc'))) end;
    out:=out||jsonb_build_array(q||jsonb_build_object('g',g,'r',r,'cl',((doc->'cl') ? fm)));
  end loop;
  return out;
end $$;

-- BLOC C : état envoyé au site (quêtes, cases de la roue, nombre de doublons par pack)
create or replace function public._dq_wheel() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce((select jsonb_agg(z) from jsonb_array_elements(case when jsonb_typeof(public._dq_cfg()->'wh'->'s')='array' and jsonb_array_length(public._dq_cfg()->'wh'->'s')>=2 then public._dq_cfg()->'wh'->'s' else
    '[{"k":"pack","n":1,"w":24},{"k":"card","q":"common","w":16},{"k":"pack","n":2,"w":12},{"k":"card","q":"uncommon","w":14},{"k":"card","q":"rare","w":10},{"k":"pack","n":1,"w":12},{"k":"card","q":"vrare","w":8},{"k":"pack","n":3,"w":4}]'::jsonb end) z),'[]'::jsonb) $$;

create or replace function public.deck_quests() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare u uuid:=auth.uid(); cfg jsonb:=public._dq_cfg();
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  return jsonb_build_object('q',public._dq_list(u),'spun',(public._dq_doc(u)->>'spun')='true',
    'wh',case when coalesce(cfg->'wh'->>'on','1') in ('0','false') then '[]'::jsonb else
      (select coalesce(jsonb_agg(case when s->>'k'='card' then jsonb_build_object('k','card','q',s->>'q','t',case s->>'q' when 'common' then 'Commune' when 'uncommon' then 'Peu commune' when 'rare' then 'Rare' when 'vrare' then 'Super rare' when 'ultra' then 'Ultra rare' when 'legendary' then 'Légendaire' else 'Mythique' end)
        else jsonb_build_object('k','pack','n',greatest(1,public._dl_int(s->>'n')),'t','+'||greatest(1,public._dl_int(s->>'n'))||' pack'||case when public._dl_int(s->>'n')>1 then 's' else '' end) end),'[]'::jsonb) from jsonb_array_elements(public._dq_wheel()) s) end,
    'dbl',least(1000,greatest(10,coalesce(nullif(public._dl_int(cfg->>'dbl'),0),150))));
end $$;

-- BLOC D : récupérer une quête (récompense réglable)
create or replace function public.deck_quest_claim(p_id text) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); doc jsonb; q jsonb; c jsonb; r int;
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  perform pg_advisory_xact_lock(hashtext('dq'||u::text));
  doc:=public._dq_doc(u);
  select z into q from jsonb_array_elements(public._dq_list(u)) z where z->>'id'=p_id;
  if q is null then return '{"err":"Quête introuvable."}'; end if;
  if (q->>'cl')='true' then return '{"err":"Déjà récupérée."}'; end if;
  if public._dl_int(q->>'v')<public._dl_int(q->>'g') then return '{"err":"Quête pas terminée."}'; end if;
  r:=greatest(1,public._dl_int(q->>'r'));
  doc:=jsonb_set(doc,'{cl}',(doc->'cl')||to_jsonb(p_id));
  insert into public.docs(collection,id,data,updated_at) values('deckquest',u::text,doc,now()) on conflict (collection,id) do update set data=excluded.data, updated_at=now();
  insert into public.docs(collection,id,data,updated_at) values('deckcol',u::text,jsonb_build_object('c',jsonb_build_object('_ep',1),'s','{}'::jsonb,'t','{}'::jsonb,'uid',u::text),now()) on conflict (collection,id) do nothing;
  select data->'c' into c from public.docs where collection='deckcol' and id=u::text;
  c:=c||jsonb_build_object('_bg',public._dl_int(c->>'_bg')+r);
  update public.docs set data=jsonb_set(data,'{c}',c) where collection='deckcol' and id=u::text;
  return jsonb_build_object('packs',r);
end $$;

-- BLOC E : roue (cases et chances réglables)
create or replace function public.deck_wheel() returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); doc jsonb; cfg jsonb:=public._dq_cfg(); segs jsonb:=public._dq_wheel(); r numeric; tot numeric; acc numeric:=0; i int:=0; cnt int; sg jsonb; kind text; n int:=0; cid text; c jsonb;
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  if coalesce(cfg->'wh'->>'on','1') in ('0','false') then return '{"err":"La roue est désactivée."}'; end if;
  perform pg_advisory_xact_lock(hashtext('dq'||u::text));
  doc:=public._dq_doc(u);
  if (doc->>'spun')='true' then return '{"err":"Tu as déjà tourné la roue aujourd''hui."}'; end if;
  cnt:=jsonb_array_length(segs);
  select coalesce(sum(greatest(0,public._dl_int(z->>'w'))),0) into tot from jsonb_array_elements(segs) z;
  if tot<=0 then return '{"err":"La roue n''est pas réglée."}'; end if;
  r:=random()*tot;
  while i<cnt-1 loop acc:=acc+greatest(0,public._dl_int(segs->i->>'w')); if r<acc then exit; end if; i:=i+1; end loop;
  sg:=segs->i; kind:=sg->>'k';
  if kind='card' then
    select z->>'id' into cid from jsonb_array_elements(public._dl_cards()) z where z->>'q'=sg->>'q' and coalesce(z->>'h','0') not in ('1','true') order by random() limit 1;
    if cid is null then kind:='pack'; n:=1; end if;
  else kind:='pack'; n:=least(20,greatest(1,public._dl_int(sg->>'n'))); end if;
  doc:=doc||jsonb_build_object('spun',true);
  insert into public.docs(collection,id,data,updated_at) values('deckquest',u::text,doc,now()) on conflict (collection,id) do update set data=excluded.data, updated_at=now();
  if kind='pack' then
    insert into public.docs(collection,id,data,updated_at) values('deckcol',u::text,jsonb_build_object('c',jsonb_build_object('_ep',1),'s','{}'::jsonb,'t','{}'::jsonb,'uid',u::text),now()) on conflict (collection,id) do nothing;
    select data->'c' into c from public.docs where collection='deckcol' and id=u::text;
    c:=c||jsonb_build_object('_bg',public._dl_int(c->>'_bg')+n);
    update public.docs set data=jsonb_set(data,'{c}',c) where collection='deckcol' and id=u::text;
    return jsonb_build_object('i',i,'k','pack','n',n);
  end if;
  perform public._dl_move(u,cid,1,false);
  return jsonb_build_object('i',i,'k','card','id',cid);
end $$;

-- BLOC F : échange des doublons (nombre réglable)
create or replace function public.deck_trade_auto() returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); c jsonb; s jsonb; pt bigint; tot bigint; k bigint; need bigint; x record; d int:=least(1000,greatest(10,coalesce(nullif(public._dl_int(public._dq_cfg()->>'dbl'),0),150)));
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text));
  select data->'c', coalesce(data->'s','{}') into c, s from public.docs where collection='deckcol' and id=u::text;
  if c is null then return jsonb_build_object('packs',0); end if;
  select coalesce(sum(public._dl_int(e.value)-greatest(1,public._dl_int(s->>e.key))),0) into tot from jsonb_each_text(c) e
    where e.key !~ '^_' and public._dl_int(e.value)-greatest(1,public._dl_int(s->>e.key))>0 and exists(select 1 from jsonb_array_elements(public._dl_cards()) z where z->>'id'=e.key);
  pt:=public._dl_int(c->>'_pt'); k:=(tot+pt)/d;
  if k<1 then return jsonb_build_object('packs',0); end if;
  need:=k*d-pt;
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
