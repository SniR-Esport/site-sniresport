-- SniRDecks > Objectifs : 3 quêtes par jour (1 pack chacune), roue de la chance (1 tour par jour).
-- Avancement du jour : public.docs, collection 'deckquest' (id = compte du joueur).

-- BLOC 1 : outils
create or replace function public._dq_day() returns text language sql stable as $$ select to_char(now() at time zone 'Europe/Paris','YYYY-MM-DD') $$;

create or replace function public._dq_doc(u uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select case when d.data->>'d'=public._dq_day() then d.data
    else jsonb_build_object('d',public._dq_day(),'decks',0,'sr',0,'shiny',0,'newc',0,'cats','{}'::jsonb,'cl','[]'::jsonb,'spun',false) end
  from (select (select data from public.docs where collection='deckquest' and id=u::text) data) d $$;

-- les 3 quêtes du jour de ce joueur, avec leur avancement
create or replace function public._dq_list(u uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare day text:=public._dq_day(); doc jsonb:=public._dq_doc(u); fam text[]; fm text; out jsonb:='[]'; cat text; duelv text; won int; played int; q jsonb;
begin
  select array_agg(x.f order by x.h) into fam from (select f, hashtext(f||u::text||day) h from unnest(array['open5','duel','sr','cat','shiny','newc']) f order by 2 limit 3) x;
  select z->>'n' into cat from jsonb_array_elements(coalesce((select data->'cats' from public.docs where collection='sniredecks' and id='config'),'[]')) z
    where exists(select 1 from jsonb_array_elements(public._dl_cards()) c where c->>'cat'=z->>'n' and coalesce(c->>'h','0') not in ('1','true')) order by hashtext((z->>'n')||u::text||day) limit 1;
  duelv:=case when hashtext('dv'||u::text||day)%2=0 then 'win' else 'play' end;
  select count(*) into played from public.duels where status='done' and (a=u or b=u) and (upd at time zone 'Europe/Paris')::date=(now() at time zone 'Europe/Paris')::date;
  select count(*) into won from public.duels where status='done' and ((a=u and win='a') or (b=u and win='b')) and (upd at time zone 'Europe/Paris')::date=(now() at time zone 'Europe/Paris')::date;
  foreach fm in array fam loop
    q:=case fm
      when 'open5' then jsonb_build_object('id','open5','t','Ouvrir 5 decks','g',5,'v',least(5,public._dl_int(doc->>'decks')))
      when 'duel' then case when duelv='win' then jsonb_build_object('id','duel','t','Gagner 1 duel','g',1,'v',least(1,won)) else jsonb_build_object('id','duel','t','Jouer 1 duel','g',1,'v',least(1,played)) end
      when 'sr' then jsonb_build_object('id','sr','t','Obtenir une carte Super rare ou plus','g',1,'v',least(1,public._dl_int(doc->>'sr')))
      when 'cat' then jsonb_build_object('id','cat','t','Obtenir une carte de la catégorie « '||coalesce(cat,'—')||' »','g',1,'v',least(1,public._dl_int(doc->'cats'->>coalesce(cat,'—'))))
      when 'shiny' then jsonb_build_object('id','shiny','t','Obtenir une carte brillante','g',1,'v',least(1,public._dl_int(doc->>'shiny')))
      else jsonb_build_object('id','newc','t','Obtenir 3 nouvelles cartes','g',3,'v',least(3,public._dl_int(doc->>'newc'))) end;
    out:=out||jsonb_build_array(q||jsonb_build_object('cl',((doc->'cl') ? fm)));
  end loop;
  return out;
end $$;

-- BLOC 2 : fonctions appelées par le site
create or replace function public.deck_quests() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare u uuid:=auth.uid();
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  return jsonb_build_object('q',public._dq_list(u),'spun',(public._dq_doc(u)->>'spun')='true');
end $$;

create or replace function public.deck_quest_tick(p jsonb) returns boolean language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); doc jsonb; cats jsonb; k text;
begin
  if u is null or p is null or jsonb_typeof(p)<>'object' then return false; end if;
  perform pg_advisory_xact_lock(hashtext('dq'||u::text));
  doc:=public._dq_doc(u); cats:=doc->'cats';
  for k in select value from jsonb_array_elements_text(case when jsonb_typeof(p->'cats')='array' then p->'cats' else '[]'::jsonb end) limit 5 loop
    cats:=jsonb_set(cats,array[left(k,60)],to_jsonb(public._dl_int(cats->>left(k,60))+1));
  end loop;
  doc:=doc||jsonb_build_object('decks',public._dl_int(doc->>'decks')+least(1,public._dl_int(p->>'decks')),
    'sr',public._dl_int(doc->>'sr')+least(5,public._dl_int(p->>'sr')),'shiny',public._dl_int(doc->>'shiny')+least(5,public._dl_int(p->>'shiny')),
    'newc',public._dl_int(doc->>'newc')+least(5,public._dl_int(p->>'newc')),'cats',cats);
  insert into public.docs(collection,id,data,updated_at) values('deckquest',u::text,doc,now()) on conflict (collection,id) do update set data=excluded.data, updated_at=now();
  return true;
end $$;

create or replace function public.deck_quest_claim(p_id text) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); doc jsonb; q jsonb; c jsonb;
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  perform pg_advisory_xact_lock(hashtext('dq'||u::text));
  doc:=public._dq_doc(u);
  select z into q from jsonb_array_elements(public._dq_list(u)) z where z->>'id'=p_id;
  if q is null then return '{"err":"Quête introuvable."}'; end if;
  if (q->>'cl')='true' then return '{"err":"Déjà récupérée."}'; end if;
  if public._dl_int(q->>'v')<public._dl_int(q->>'g') then return '{"err":"Quête pas terminée."}'; end if;
  doc:=jsonb_set(doc,'{cl}',(doc->'cl')||to_jsonb(p_id));
  insert into public.docs(collection,id,data,updated_at) values('deckquest',u::text,doc,now()) on conflict (collection,id) do update set data=excluded.data, updated_at=now();
  insert into public.docs(collection,id,data,updated_at) values('deckcol',u::text,jsonb_build_object('c',jsonb_build_object('_ep',1),'s','{}'::jsonb,'t','{}'::jsonb,'uid',u::text),now()) on conflict (collection,id) do nothing;
  select data->'c' into c from public.docs where collection='deckcol' and id=u::text;
  c:=c||jsonb_build_object('_bg',public._dl_int(c->>'_bg')+1);
  update public.docs set data=jsonb_set(data,'{c}',c) where collection='deckcol' and id=u::text;
  return jsonb_build_object('packs',1);
end $$;

-- roue : 8 cases (mêmes que sur le site), 1 tour par jour
create or replace function public.deck_wheel() returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); doc jsonb; r numeric; i int:=0; acc numeric:=0; w numeric[]:=array[24,16,12,14,10,12,8,4]; kind text; n int:=0; qq text; cid text; c jsonb;
begin
  if u is null then return '{"err":"Connecte-toi."}'; end if;
  perform pg_advisory_xact_lock(hashtext('dq'||u::text));
  doc:=public._dq_doc(u);
  if (doc->>'spun')='true' then return '{"err":"Tu as déjà tourné la roue aujourd''hui."}'; end if;
  r:=random()*100;
  while i<7 loop acc:=acc+w[i+1]; if r<acc then exit; end if; i:=i+1; end loop;
  -- 0 +1 pack · 1 Commune · 2 +2 packs · 3 Peu commune · 4 Rare · 5 +1 pack · 6 Super rare · 7 +3 packs
  if i in (0,2,5,7) then kind:='pack'; n:=case i when 0 then 1 when 2 then 2 when 5 then 1 else 3 end;
  else kind:='card'; qq:=case i when 1 then 'common' when 3 then 'uncommon' when 4 then 'rare' else 'vrare' end;
    select z->>'id' into cid from jsonb_array_elements(public._dl_cards()) z where z->>'q'=qq and coalesce(z->>'h','0') not in ('1','true') order by random() limit 1;
    if cid is null then kind:='pack'; n:=1; end if;
  end if;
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

-- BLOC 3 : droits
revoke all on function public.deck_quests(), public.deck_quest_tick(jsonb), public.deck_quest_claim(text), public.deck_wheel() from public, anon;
grant execute on function public.deck_quests(), public.deck_quest_tick(jsonb), public.deck_quest_claim(text), public.deck_wheel() to authenticated;
