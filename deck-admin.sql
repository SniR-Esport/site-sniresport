-- SniRDecks : l'admin peut donner / retirer des cartes à un compte (outil « Gérer les collections » dans l'app).
-- À coller dans Supabase > SQL Editor > Run (une seule fois). Réservé aux admins (public.is_admin()).

create or replace function public.admin_deck_get(p_uid text) returns jsonb
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_admin() then return null; end if;
  return (select data from public.docs where collection = 'deckcol' and id = p_uid);
end $$;

create or replace function public.admin_deck_set(p_uid text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare c jsonb;
begin
  if not public.is_admin() then return false; end if;
  if p_uid is null or p_uid !~ '^[0-9a-fA-F-]{36}$' then return false; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 60000 then return false; end if;
  /* _adm = horodatage : le site remplace alors la collection du joueur par celle-ci (au lieu de fusionner) */
  c := jsonb_set(coalesce(p_data->'c', '{}'::jsonb), '{_adm}', to_jsonb((extract(epoch from now()) * 1000)::bigint));
  insert into public.docs(collection, id, data, updated_at)
    values ('deckcol', p_uid, jsonb_build_object('c', c, 's', coalesce(p_data->'s', '{}'::jsonb), 'uid', p_uid), now())
  on conflict (collection, id) do update set data = excluded.data, updated_at = now();
  return true;
end $$;

grant execute on function public.admin_deck_get(text) to authenticated;
grant execute on function public.admin_deck_set(text, jsonb) to authenticated;

-- Liste de TOUS les comptes du site (membres ou non), avec le pseudo du membre lié s'il y en a un.
create or replace function public.admin_deck_accounts(p_q text default '')
returns table(id uuid, email text, name text, avatar text, provider text, member text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return; end if;
  return query
  select u.id, u.email::text,
         coalesce(u.raw_user_meta_data->'custom_claims'->>'global_name',
                  u.raw_user_meta_data->>'full_name',
                  u.raw_user_meta_data->>'name',
                  split_part(coalesce(u.email,''),'@',1))::text,
         (u.raw_user_meta_data->>'avatar_url')::text,
         coalesce(u.raw_app_meta_data->>'provider','')::text,
         (select m.data->>'pseudo' from public.docs m where m.collection = 'members' and m.data->>'uid' = u.id::text limit 1)::text
    from auth.users u
   where lower(coalesce(u.raw_user_meta_data->'custom_claims'->>'global_name','') || ' ' ||
               coalesce(u.raw_user_meta_data->>'full_name','') || ' ' ||
               coalesce(u.raw_user_meta_data->>'name','') || ' ' ||
               coalesce(u.email,'') || ' ' ||
               coalesce((select m.data->>'pseudo' from public.docs m where m.collection = 'members' and m.data->>'uid' = u.id::text limit 1),'')) like '%' || lower(coalesce(p_q,'')) || '%'
   order by u.created_at desc
   limit 200;
end $$;

grant execute on function public.admin_deck_accounts(text) to authenticated;
