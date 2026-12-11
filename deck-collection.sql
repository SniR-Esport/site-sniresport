-- SniRDecks : collection de cartes enregistrée PAR COMPTE (et plus seulement dans le navigateur).
-- À coller dans Supabase > SQL Editor > Run (une seule fois).
-- Chaque compte connecté ne peut lire / écrire QUE sa propre collection (docs, collection 'deckcol').

create or replace function public.deck_get() returns jsonb
language sql security definer stable set search_path = public as $$
  select data from public.docs
   where collection = 'deckcol' and id = auth.uid()::text and auth.uid() is not null
$$;

create or replace function public.deck_set(p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 60000 then return false; end if;
  insert into public.docs(collection, id, data, updated_at)
    values ('deckcol', auth.uid()::text, jsonb_build_object('c', coalesce(p_data->'c','{}'::jsonb), 's', coalesce(p_data->'s','{}'::jsonb), 'uid', auth.uid()::text), now())
  on conflict (collection, id) do update set data = excluded.data, updated_at = now();
  return true;
end $$;

grant execute on function public.deck_get() to authenticated;
grant execute on function public.deck_set(jsonb) to authenticated;
