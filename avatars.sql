-- Photos de profil Discord des membres : permet d'afficher la photo du graphiste sur les commandes
-- (pôle Graphisme). Ne renvoie QUE l'adresse de l'image Discord des membres liés à un compte,
-- jamais l'e-mail ni d'autres infos. Réservé aux membres connectés.
-- À coller dans Supabase > SQL Editor > Run (une seule fois).

drop function if exists public.member_avatars();
create function public.member_avatars()
returns table(id text, avatar text)
language sql stable security definer set search_path = public as $$
  select m.id::text, (u.raw_user_meta_data->>'avatar_url')::text
  from public.docs m
  join auth.users u on u.id::text = m.data->>'uid'
  where m.collection = 'members'
    and (u.raw_user_meta_data->>'avatar_url') like 'https://cdn.discordapp.com/%'
    and (
      exists (select 1 from public.docs x where x.collection = 'members' and x.data->>'uid' = auth.uid()::text)
      or public.is_admin()
    );
$$;

revoke all on function public.member_avatars() from public;
grant execute on function public.member_avatars() to authenticated;
