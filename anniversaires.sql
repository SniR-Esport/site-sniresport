-- Anniversaires : permet à l'onglet « Concept » du pôle Communication d'afficher la date
-- de naissance (date seulement, jamais les autres infos) des membres qui l'ont remplie dans
-- « Infos personnelles », pour calculer le prochain anniversaire et l'âge. Réservé aux membres connectés.
-- À coller dans Supabase > SQL Editor > Run (une seule fois).

drop function if exists public.member_birthdays();
create function public.member_birthdays()
returns table(id text, d text)
language sql stable security definer set search_path = public as $$
  select d.id::text, d.data->'info'->>'naiss'
  from public.docs d
  where d.collection = 'perso'
    and d.data->'info'->>'naiss' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and (
      exists (select 1 from public.docs m where m.collection = 'members' and m.data->>'uid' = auth.uid()::text)
      or public.is_admin()
    );
$$;

revoke all on function public.member_birthdays() from public;
grant execute on function public.member_birthdays() to authenticated;
