-- Double authentification, côté serveur.
--  * un compte qui a activé la 2FA n'accède à la base que si sa session est validée par le code (niveau « aal2») ;
--  * le Président, le Vice-Président et l'admin du site DOIVENT avoir activé la 2FA : sans elle, la base leur reste fermée
--    (ils activent la 2FA sur le site : Compte > Paramètres du compte, ce qui ne demande pas la base) ;
--  * les autres comptes ne sont pas touchés.
-- À coller dans Supabase > SQL Editor > Run (relançable sans risque).
-- À lancer SEULEMENT après avoir activé la 2FA sur ton propre compte et vérifié qu'elle fonctionne.

create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
      or (
        not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
        and not (
          coalesce(public.is_admin(), false)
          or exists (select 1 from public.docs m
                      where m.collection = 'members' and m.data->>'uid' = auth.uid()::text
                        and (m.data->>'role' in ('Président','Vice-Président')
                             or coalesce(m.data->'roles','[]'::jsonb) ?| array['Président','Vice-Président']))
        )
      )
$$;

-- Le site demande si le compte doit encore activer la 2FA (membre du bureau sans 2FA).
create or replace function public.mfa_required() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select auth.uid() is not null
     and not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
     and (
       coalesce(public.is_admin(), false)
       or exists (select 1 from public.docs m
                   where m.collection = 'members' and m.data->>'uid' = auth.uid()::text
                     and (m.data->>'role' in ('Président','Vice-Président')
                          or coalesce(m.data->'roles','[]'::jsonb) ?| array['Président','Vice-Président']))
     )
$$;

revoke all on function public.mfa_ok() from public, anon;
revoke all on function public.mfa_required() from public, anon;
grant execute on function public.mfa_ok() to authenticated;
grant execute on function public.mfa_required() to authenticated;

drop policy if exists mfa_docs on public.docs;
create policy mfa_docs on public.docs as restrictive for all to authenticated
  using (public.mfa_ok()) with check (public.mfa_ok());

notify pgrst, 'reload schema';
