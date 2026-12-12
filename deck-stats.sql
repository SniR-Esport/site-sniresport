-- SniRDecks : statistiques globales (page détail d'une carte) + dates d'obtention.
-- À coller dans Supabase > SQL Editor > Run (une seule fois).
-- Renvoie uniquement des totaux anonymes : aucun pseudo, aucun identifiant.

create or replace function public.deck_stats() returns jsonb
language sql security definer stable set search_path = public as $$
  with d as (select data from public.docs where collection = 'deckcol'),
  o as (select e.key as id, count(*) as n from d, jsonb_each_text(d.data->'c') e where e.key !~ '^_' and e.value ~ '^[0-9]+$' and e.value::int > 0 group by e.key),
  s as (select e.key as id, count(*) as n from d, jsonb_each_text(d.data->'s') e where e.key !~ '^_' and e.value ~ '^[0-9]+$' and e.value::int > 0 group by e.key)
  select jsonb_build_object(
    'players', (select count(*) from d where d.data->'c' <> '{}'::jsonb),
    'o', coalesce((select jsonb_object_agg(id, n) from o), '{}'::jsonb),
    's', coalesce((select jsonb_object_agg(id, n) from s), '{}'::jsonb))
$$;
grant execute on function public.deck_stats() to anon, authenticated;

-- conserve aussi les dates d'obtention (champ 't') dans la collection du compte
create or replace function public.deck_set(p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 60000 then return false; end if;
  insert into public.docs(collection, id, data, updated_at)
    values ('deckcol', auth.uid()::text, jsonb_build_object('c', coalesce(p_data->'c','{}'::jsonb), 's', coalesce(p_data->'s','{}'::jsonb), 't', coalesce(p_data->'t','{}'::jsonb), 'uid', auth.uid()::text), now())
  on conflict (collection, id) do update set data = excluded.data, updated_at = now();
  return true;
end $$;
grant execute on function public.deck_set(jsonb) to authenticated;
