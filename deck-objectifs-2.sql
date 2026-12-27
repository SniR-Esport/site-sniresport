-- Objectifs v2 : lots de la roue sur plusieurs cases, packs par échange, tours de roue bonus

-- BLOC G : cases de la roue (un lot peut occuper plusieurs cases, sa chance totale ne change pas)
create or replace function public._dq_wheel() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce((select jsonb_agg(jsonb_set(x.z,'{w}',to_jsonb(x.w/x.c)) order by x.ci, x.o) from (
    select t.z, t.o, ci.ci, ci.c, public._dl_int(t.z->>'w')::numeric w from (select z, o from jsonb_array_elements(case when jsonb_typeof(public._dq_cfg()->'wh'->'s')='array' and jsonb_array_length(public._dq_cfg()->'wh'->'s')>=1 then public._dq_cfg()->'wh'->'s' else
      '[{"k":"pack","n":1,"w":24},{"k":"card","q":"common","w":16},{"k":"pack","n":2,"w":12},{"k":"card","q":"uncommon","w":14},{"k":"card","q":"rare","w":10},{"k":"pack","n":1,"w":12},{"k":"card","q":"vrare","w":8},{"k":"pack","n":3,"w":4}]'::jsonb end) with ordinality t(z,o)) t,
    lateral (select g ci, least(6,greatest(1,coalesce(nullif(public._dl_int(t.z->>'c'),0),1))) c from generate_series(1,least(6,greatest(1,coalesce(nullif(public._dl_int(t.z->>'c'),0),1)))) g) ci) x),'[]'::jsonb) $$;

-- tours de roue disponibles : 1 par jour + les tours bonus
create or replace function public._dq_spins(u uuid) returns int language sql stable security definer set search_path=public as $$
  select (case when (public._dq_doc(u)->>'spun')='true' then 0 else 1 end)
       + coalesce((select public._dl_int(data->>'n') from public.docs where collection='deckspin' and id=u::text),0)::int $$;

-- BLOC H : état envoyé au site
create or replace function public.deck_quests() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare u uuid:=auth.uid(); cfg jsonb:=public._dq_cfg();
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  return jsonb_build_object('q',public._dq_list(u),'spun',public._dq_spins(u)<1,'spins',public._dq_spins(u),
    'wh',case when coalesce(cfg->'wh'->>'on','1') in ('0','false') then '[]'::jsonb else
      (select coalesce(jsonb_agg(case when s->>'k'='card' then jsonb_build_object('k','card','q',s->>'q','t',case s->>'q' when 'common' then 'Commune' when 'uncommon' then 'Peu commune' when 'rare' then 'Rare' when 'vrare' then 'Super rare' when 'ultra' then 'Ultra rare' when 'legendary' then 'Légendaire' else 'Mythique' end)
        else jsonb_build_object('k','pack','n',greatest(1,public._dl_int(s->>'n')),'t','+'||greatest(1,public._dl_int(s->>'n'))||' pack'||case when public._dl_int(s->>'n')>1 then 's' else '' end) end),'[]'::jsonb) from jsonb_array_elements(public._dq_wheel()) s) end,
    'dbl',least(1000,greatest(10,coalesce(nullif(public._dl_int(cfg->>'dbl'),0),150))),
    'dp',least(20,greatest(1,coalesce(nullif(public._dl_int(cfg->>'dp'),0),1))));
end $$;

-- BLOC I : tour de roue (utilise d'abord le tour du jour, puis les tours bonus)
create or replace function public.deck_wheel() returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); doc jsonb; cfg jsonb:=public._dq_cfg(); segs jsonb:=public._dq_wheel(); r numeric; tot numeric; acc numeric:=0; i int:=0; cnt int; sg jsonb; kind text; n int:=0; cid text; c jsonb; bn int;
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  if coalesce(cfg->'wh'->>'on','1') in ('0','false') then return '{"err":"La roue est désactivée."}'; end if;
  perform pg_advisory_xact_lock(hashtext('dq'||u::text));
  doc:=public._dq_doc(u);
  select coalesce(public._dl_int(data->>'n'),0) into bn from public.docs where collection='deckspin' and id=u::text;
  bn:=coalesce(bn,0);
  if (doc->>'spun')='true' and bn<1 then return '{"err":"Tu n''as plus de tour de roue aujourd''hui."}'; end if;
  cnt:=jsonb_array_length(segs);
  select coalesce(sum(greatest(0,(z->>'w')::numeric)),0) into tot from jsonb_array_elements(segs) z;
  if tot<=0 then return '{"err":"La roue n''est pas réglée."}'; end if;
  r:=random()*tot;
  while i<cnt-1 loop acc:=acc+greatest(0,(segs->i->>'w')::numeric); if r<acc then exit; end if; i:=i+1; end loop;
  sg:=segs->i; kind:=sg->>'k';
  if kind='card' then
    select z->>'id' into cid from jsonb_array_elements(public._dl_cards()) z where z->>'q'=sg->>'q' and coalesce(z->>'h','0') not in ('1','true') order by random() limit 1;
    if cid is null then kind:='pack'; n:=1; end if;
  else kind:='pack'; n:=least(20,greatest(1,public._dl_int(sg->>'n'))); end if;
  if (doc->>'spun')='true' then
    update public.docs set data=jsonb_build_object('n',bn-1), updated_at=now() where collection='deckspin' and id=u::text;
  else
    doc:=doc||jsonb_build_object('spun',true);
    insert into public.docs(collection,id,data,updated_at) values('deckquest',u::text,doc,now()) on conflict (collection,id) do update set data=excluded.data, updated_at=now();
  end if;
  if kind='pack' then
    insert into public.docs(collection,id,data,updated_at) values('deckcol',u::text,jsonb_build_object('c',jsonb_build_object('_ep',1),'s','{}'::jsonb,'t','{}'::jsonb,'uid',u::text),now()) on conflict (collection,id) do nothing;
    select data->'c' into c from public.docs where collection='deckcol' and id=u::text;
    c:=c||jsonb_build_object('_bg',public._dl_int(c->>'_bg')+n);
    update public.docs set data=jsonb_set(data,'{c}',c) where collection='deckcol' and id=u::text;
    return jsonb_build_object('i',i,'k','pack','n',n,'left',public._dq_spins(u));
  end if;
  perform public._dl_move(u,cid,1,false);
  return jsonb_build_object('i',i,'k','card','id',cid,'left',public._dq_spins(u));
end $$;

-- BLOC J : échange de doublons (nombre de doublons et nombre de packs réglables)
create or replace function public.deck_trade_auto() returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); c jsonb; s jsonb; pt bigint; tot bigint; k bigint; need bigint; x record; d int:=least(1000,greatest(10,coalesce(nullif(public._dl_int(public._dq_cfg()->>'dbl'),0),150))); dp int:=least(20,greatest(1,coalesce(nullif(public._dl_int(public._dq_cfg()->>'dp'),0),1)));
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
  c:=c||jsonb_build_object('_pt',0,'_bg',public._dl_int(c->>'_bg')+k*dp);
  update public.docs set data=jsonb_set(data,'{c}',c) where collection='deckcol' and id=u::text;
  return jsonb_build_object('packs',k*dp);
end $$;

-- BLOC K : admin : ajouter ou retirer des tours de roue à un joueur (delta 0 = juste lire)
create or replace function public.admin_wheel_spins(p_uid text, p_delta int) returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if not public.is_admin() then return null; end if;
  if p_uid is null or p_uid !~ '^[0-9a-fA-F-]{36}$' then return null; end if;
  select coalesce(public._dl_int(data->>'n'),0) into n from public.docs where collection='deckspin' and id=p_uid;
  n:=greatest(0,least(999,coalesce(n,0)+coalesce(p_delta,0)));
  insert into public.docs(collection,id,data,updated_at) values('deckspin',p_uid,jsonb_build_object('n',n),now()) on conflict (collection,id) do update set data=excluded.data, updated_at=now();
  return n;
end $$;
revoke all on function public.admin_wheel_spins(text,int), public._dq_spins(uuid) from public, anon;
grant execute on function public.admin_wheel_spins(text,int) to authenticated;
