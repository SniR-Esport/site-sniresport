-- Espace personnel : chaque membre ne peut lire / modifier QUE son propre espace
-- (collection 'perso', un document par membre, même identifiant que la fiche du membre).
-- Le Président et le Vice-Président peuvent LIRE tous les espaces, pas les modifier.
-- À coller dans Supabase > SQL Editor > Run (une seule fois). N'affecte pas les autres collections.

drop policy if exists perso_sel on public.docs;
drop policy if exists perso_ins on public.docs;
drop policy if exists perso_upd on public.docs;
drop policy if exists perso_del on public.docs;

-- Le membre connecté est-il le propriétaire de ce document ?
create or replace function public.perso_owner(doc_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.docs m
    where m.collection = 'members' and m.id = doc_id
      and m.data->>'uid' = auth.uid()::text
  );
$$;

-- Le membre connecté est-il Président ou Vice-Président ?
create or replace function public.perso_boss() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.docs m
    where m.collection = 'members' and m.data->>'uid' = auth.uid()::text
      and (m.data->>'role' in ('Président','Vice-Président')
           or coalesce(m.data->'roles','[]'::jsonb) ?| array['Président','Vice-Président'])
  );
$$;

create policy perso_sel on public.docs as restrictive for select to authenticated
  using (collection <> 'perso' or public.perso_owner(id) or public.perso_boss() or public.is_admin());
create policy perso_ins on public.docs as restrictive for insert to authenticated
  with check (collection <> 'perso' or public.perso_owner(id) or public.is_admin());
create policy perso_upd on public.docs as restrictive for update to authenticated
  using (collection <> 'perso' or public.perso_owner(id) or public.is_admin())
  with check (collection <> 'perso' or public.perso_owner(id) or public.is_admin());
create policy perso_del on public.docs as restrictive for delete to authenticated
  using (collection <> 'perso' or public.perso_owner(id) or public.is_admin());
