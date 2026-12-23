-- Durcissement de la base. À coller dans Supabase > SQL Editor > Run (peut être relancé sans risque, aucune donnée n'est modifiée).
--  * s'assure que la sécurité par lignes est bien active sur la table docs ;
--  * la collection d'un joueur SniRDecks (deckcol) n'est lisible / modifiable que par lui-même (ou l'admin) ;
--  * les fonctions réservées aux comptes connectés ne sont plus appelables par un visiteur anonyme.

alter table public.docs enable row level security;

drop policy if exists deckcol_sel on public.docs;
drop policy if exists deckcol_ins on public.docs;
drop policy if exists deckcol_upd on public.docs;
drop policy if exists deckcol_del on public.docs;
create policy deckcol_sel on public.docs as restrictive for select to authenticated
  using (collection <> 'deckcol' or id = auth.uid()::text or public.is_admin());
create policy deckcol_ins on public.docs as restrictive for insert to authenticated
  with check (collection <> 'deckcol' or id = auth.uid()::text or public.is_admin());
create policy deckcol_upd on public.docs as restrictive for update to authenticated
  using (collection <> 'deckcol' or id = auth.uid()::text or public.is_admin())
  with check (collection <> 'deckcol' or id = auth.uid()::text or public.is_admin());
create policy deckcol_del on public.docs as restrictive for delete to authenticated
  using (collection <> 'deckcol' or id = auth.uid()::text or public.is_admin());

do $$
declare f text;
begin
  foreach f in array array[
    'public.is_member()','public.claim_member(text,text)','public.member_birthdays()',
    'public.perso_owner(text)','public.perso_boss()','public.compta_has(text[])','public.compta_access()',
    'public.my_contracts()','public.deck_get()','public.deck_set(jsonb)'
  ] loop
    begin
      execute format('revoke all on function %s from public, anon', f);
      execute format('grant execute on function %s to authenticated', f);
    exception when undefined_function or undefined_object then null;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';
