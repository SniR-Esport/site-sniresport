-- Espace personnel : le Président et le Vice-Président peuvent aussi REMPLIR / MODIFIER
-- l'espace d'un autre membre (onglet « Infos personnelles »). Le membre garde son droit de
-- lecture / écriture sur le sien. Les autres membres ne voient toujours que le leur.
-- À coller dans Supabase > SQL Editor > Run (une seule fois, après perso-prive.sql).

drop policy if exists perso_ins on public.docs;
drop policy if exists perso_upd on public.docs;

create policy perso_ins on public.docs as restrictive for insert to authenticated
  with check (collection <> 'perso' or public.perso_owner(id) or public.perso_boss() or public.is_admin());
create policy perso_upd on public.docs as restrictive for update to authenticated
  using (collection <> 'perso' or public.perso_owner(id) or public.perso_boss() or public.is_admin())
  with check (collection <> 'perso' or public.perso_owner(id) or public.perso_boss() or public.is_admin());
