-- Trésorerie (pôle Administratif) : entrées, sorties et paiements mensuels.
-- À coller dans Supabase > SQL Editor > Run (une seule fois ; peut être relancé sans risque).
--  * seuls le Président, le Vice-Président et l'admin du site peuvent lire et écrire la trésorerie ;
--  * seul le Président (ou l'admin) peut supprimer ;
--  * un membre ne peut pas se donner lui-même un rôle, ni prendre la fiche d'un Président ou Vice-Président
--    (sans ça, la règle ci-dessus pourrait être contournée).

create or replace function public.compta_has(r text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.is_admin(), false) or exists (
    select 1 from public.docs m
    where m.collection = 'members' and m.data->>'uid' = auth.uid()::text
      and (m.data->>'role' = any(r)
           or (jsonb_typeof(m.data->'roles') = 'array' and m.data->'roles' ?| r))
  );
$$;

-- Le site appelle cette fonction pour savoir si la trésorerie est activée et accessible.
create or replace function public.compta_access() returns boolean
language sql stable security definer set search_path = public as $$
  select public.compta_has(array['Président','Vice-Président']);
$$;

revoke all on function public.compta_has(text[]) from public, anon;
revoke all on function public.compta_access() from public, anon;
grant execute on function public.compta_has(text[]) to authenticated;
grant execute on function public.compta_access() to authenticated;

drop policy if exists compta_sel on public.docs;
drop policy if exists compta_ins on public.docs;
drop policy if exists compta_upd on public.docs;
drop policy if exists compta_del on public.docs;
create policy compta_sel on public.docs as restrictive for select to authenticated
  using (collection <> 'compta' or public.compta_access());
create policy compta_ins on public.docs as restrictive for insert to authenticated
  with check (collection <> 'compta' or public.compta_access());
create policy compta_upd on public.docs as restrictive for update to authenticated
  using (collection <> 'compta' or public.compta_access())
  with check (collection <> 'compta' or public.compta_access());
create policy compta_del on public.docs as restrictive for delete to authenticated
  using (collection <> 'compta' or public.compta_has(array['Président']));

create or replace function public.docs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare bureau text[] := array['Président','Vice-Président']; mail text; was_boss boolean;
begin
  -- SQL Editor et tâches internes (aucun compte connecté) : rien à contrôler
  if auth.uid() is null then return coalesce(new, old); end if;

  if tg_op = 'DELETE' then
    if old.collection = 'compta' and not public.compta_has(array['Président']) then
      raise exception 'Seul le Président peut supprimer dans la trésorerie';
    end if;
    return old;
  end if;
  if public.compta_access() then return new; end if;

  if new.collection = 'compta' or (tg_op = 'UPDATE' and old.collection = 'compta') then
    raise exception 'Trésorerie réservée au Président et au Vice-Président';
  end if;

  if tg_op = 'UPDATE' and old.collection = 'members' and new.collection = 'members' and new.id = old.id then
    if new.data->'role' is distinct from old.data->'role'
       or new.data->'roles' is distinct from old.data->'roles' then
      raise exception 'Seuls le Président et le Vice-Président peuvent changer un rôle';
    end if;
    was_boss := coalesce(old.data->>'role' = any(bureau), false)
      or (jsonb_typeof(old.data->'roles') = 'array' and old.data->'roles' ?| bureau);
    if was_boss and (new.data->>'email' is distinct from old.data->>'email'
                     or new.data->>'uid' is distinct from old.data->>'uid') then
      -- seule exception : la personne relie son propre compte, avec l'adresse de sa fiche
      select lower(trim(email)) into mail from auth.users
       where id = auth.uid() and email_confirmed_at is not null;
      if not (coalesce(old.data->>'uid','') = '' and new.data->>'uid' = auth.uid()::text
              and new.data->>'email' is not distinct from old.data->>'email'
              and coalesce(mail,'') <> '' and mail = lower(trim(coalesce(old.data->>'email','')))) then
        raise exception 'Cette fiche ne peut être reliée que par son titulaire';
      end if;
    end if;
  elsif new.collection = 'members' then
    if coalesce(new.data->>'role' = any(bureau), false)
       or (jsonb_typeof(new.data->'roles') = 'array' and new.data->'roles' ?| bureau) then
      raise exception 'Seuls le Président et le Vice-Président peuvent donner ce rôle';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists docs_guard on public.docs;
create trigger docs_guard before insert or update or delete on public.docs
  for each row execute function public.docs_guard();

notify pgrst, 'reload schema';
