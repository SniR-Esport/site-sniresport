-- Partie publique du site : expose UNIQUEMENT une sélection de données (pas d'emails, vrais noms, codes, stats détaillées).
-- À lancer dans Supabase > SQL Editor.
create or replace function public.public_site() returns jsonb
language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'poles', coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',data->>'name','parent',data->>'parent','logo',data->>'logo','order',data->'order')) from docs where collection='poles'),'[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('pseudo',data->>'pseudo','role',data->>'role','pole',data->>'pole','hide',(data->>'pub'='false' or (data->>'site'='true' and coalesce(data->>'pub','')<>'true')))) from docs where collection='members' and coalesce(data->>'pseudo','')<>''),'[]'::jsonb),
    'trk', coalesce((select jsonb_object_agg(substr(id,5), coalesce((select jsonb_agg(jsonb_build_object('name',p->>'name','country',p->>'country','tracker',p->>'tracker','startgg',p->>'startgg')) from jsonb_array_elements(coalesce(data->'players','[]'::jsonb)) p),'[]'::jsonb)) from docs where collection='teaminfo' and id like 'trk\_%'),'{}'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('date',data->>'date','time',data->>'time','end',data->>'end','pole',data->>'pole','title',data->>'title','tname',data->>'tname','opp',data->>'ss','cancel',data->>'cancel') order by data->>'date', data->>'time') from docs where collection='events' and (data->>'date') >= (current_date - 1)::text),'[]'::jsonb),
    'scrims', coalesce((select jsonb_agg(jsonb_build_object('pole',data->>'pole','when',data->>'when','result',data->>'result','score',data->>'score','opp',data->>'structure','format',data->>'format')) from docs where collection='scrimres' and coalesce(data->>'result','')<>''),'[]'::jsonb),
    'valo', coalesce((select jsonb_agg(jsonb_build_object('pole',data->>'pole','date',data->>'date','time',data->>'time','opp',data->>'opp','oppLogo',data->>'oppLogo','type',data->>'type','map',data->>'map','rounds',data->>'rounds','aw',data->'aw','al',data->'al','dw',data->'dw','dl',data->'dl','ts',data->'ts','tt',data->'tt','players',(select coalesce(jsonb_agg(pp->>'name'),'[]'::jsonb) from jsonb_array_elements(coalesce(data->'players','[]'::jsonb)) pp))) from docs where collection='valmatch'),'[]'::jsonb)
  );
$$;
grant usage on schema public to anon;
grant execute on function public.public_site() to anon, authenticated;
