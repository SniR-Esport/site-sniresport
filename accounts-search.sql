-- Recherche des comptes déjà connectés au site (pseudo, photo de profil) pour les ajouter comme membres.
-- À coller dans Supabase > SQL Editor > Run (une seule fois). Réservé aux admins.

create or replace function public.list_accounts(p_q text default '')
returns table(id uuid, email text, name text, avatar text, provider text)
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
         coalesce(u.raw_app_meta_data->>'provider','')::text
    from auth.users u
   where not exists (select 1 from public.docs d
                      where d.collection = 'members' and d.data->>'uid' = u.id::text)
     and lower(coalesce(u.raw_user_meta_data->'custom_claims'->>'global_name','') || ' ' ||
               coalesce(u.raw_user_meta_data->>'full_name','') || ' ' ||
               coalesce(u.raw_user_meta_data->>'name','') || ' ' ||
               coalesce(u.email,'')) like '%' || lower(coalesce(p_q,'')) || '%'
   order by u.created_at desc
   limit 30;
end $$;

grant execute on function public.list_accounts(text) to authenticated;
