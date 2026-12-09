-- Accès à l'espace membres avec la seule adresse mail (plus de code d'accès).
-- À coller dans Supabase > SQL Editor > Run (une seule fois).
-- La personne se connecte avec son adresse (code reçu par mail) ; si cette adresse
-- est enregistrée sur une fiche membre, son compte est relié automatiquement.

create or replace function public.claim_member_auto() returns boolean
language plpgsql security definer set search_path = public as $$
declare mid text; em text;
begin
  if auth.uid() is null then return false; end if;
  select lower(trim(email)) into em from auth.users
   where id = auth.uid() and email_confirmed_at is not null;
  if coalesce(em,'') = '' then return false; end if;
  select id into mid from public.docs
   where collection = 'members'
     and coalesce(data->>'uid','') = ''
     and coalesce(data->>'role','') <> 'Président'
     and lower(trim(coalesce(data->>'email',''))) = em
   limit 1;
  if mid is null then return false; end if;
  update public.docs set data = jsonb_set(data, '{uid}', to_jsonb(auth.uid()::text))
   where collection = 'members' and id = mid;
  return true;
end $$;

grant execute on function public.claim_member_auto() to authenticated;
