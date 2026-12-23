-- Double authentification : côté serveur, un compte qui a activé la 2FA n'a accès à la base
-- QUE si sa session est validée par le code à 6 chiffres (niveau « aal2 »).
-- Les comptes sans 2FA ne sont pas touchés. À coller dans Supabase > SQL Editor > Run (relançable sans risque).
-- À lancer APRÈS la mise en ligne de la double authentification dans le site.

create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;
revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

drop policy if exists mfa_docs on public.docs;
create policy mfa_docs on public.docs as restrictive for all to authenticated
  using (public.mfa_ok()) with check (public.mfa_ok());

notify pgrst, 'reload schema';
