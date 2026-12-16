-- Trésorerie et contrats (pôle Administratif), + « Contrat » dans l'Espace personnel.
-- À coller dans Supabase > SQL Editor > Run (peut être relancé sans risque, aucune donnée n'est effacée).
--  * seuls le Président, le Vice-Président et l'admin du site peuvent lire et écrire la trésorerie ;
--  * seul le Président (ou l'admin) peut supprimer ;
--  * un membre lit uniquement SES contrats (reliés à sa fiche par le bureau), sans la note du bureau ;
--  * un membre ne peut pas se donner lui-même un rôle, ni prendre, créer ou supprimer la fiche de quelqu'un
--    (sans ça, les règles ci-dessus pourraient être contournées).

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

-- Contrats du compte connecté, pour son Espace personnel. Pour un contrat « à créer », les fichiers (brouillons) ne sont pas transmis.
create or replace function public.my_contracts() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'type', c.data->'type', 'label', c.data->'label', 'st', c.data->'st',
      'start', c.data->'start', 'end', c.data->'end', 'amt', c.data->'amt', 'per', c.data->'per',
      'files', case when c.data->>'st' = 'new' then '[]'::jsonb else coalesce(c.data->'files','[]'::jsonb) end)), '[]'::jsonb)
  from public.docs c
  where c.collection = 'compta' and c.data->>'k' = 'ct' and c.data->>'st' in ('new','sign','ok','stop')
    and coalesce(c.data->>'mid','') <> ''
    and exists (select 1 from public.docs m where m.collection = 'members'
                 and m.id = c.data->>'mid' and m.data->>'uid' = auth.uid()::text);
$$;
revoke all on function public.my_contracts() from public, anon;
grant execute on function public.my_contracts() to authenticated;

-- Permet au site de savoir si cette version du code est installée.
create or replace function public.contracts_version() returns int language sql immutable as $$ select 2 $$;
revoke all on function public.contracts_version() from public, anon;
grant execute on function public.contracts_version() to authenticated;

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
declare mail text;
begin
  -- SQL Editor et tâches internes (aucun compte connecté) : rien à contrôler
  if auth.uid() is null then return coalesce(new, old); end if;

  if tg_op = 'DELETE' then
    if old.collection = 'compta' and not public.compta_has(array['Président']) then
      raise exception 'Seul le Président peut supprimer dans la trésorerie';
    end if;
    if old.collection = 'members' and not public.compta_access() then
      raise exception 'Seuls le Président et le Vice-Président peuvent supprimer un membre';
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
    -- le compte relié et l'adresse d'une fiche décident de qui voit quoi : ils ne changent pas librement
    -- (la personne peut seulement modifier l'adresse de sa propre fiche, déjà reliée)
    if new.data->>'uid' is distinct from old.data->>'uid'
       or (new.data->>'email' is distinct from old.data->>'email'
           and coalesce(old.data->>'uid','') <> auth.uid()::text) then
      -- seule exception : la personne relie son propre compte, avec l'adresse de sa fiche
      select lower(trim(email)) into mail from auth.users
       where id = auth.uid() and email_confirmed_at is not null;
      if not (coalesce(old.data->>'uid','') = '' and new.data->>'uid' = auth.uid()::text
              and new.data->>'email' is not distinct from old.data->>'email'
              and coalesce(mail,'') <> '' and mail = lower(trim(coalesce(old.data->>'email','')))) then
        raise exception 'Cette fiche ne peut être reliée que par son titulaire';
      end if;
    end if;
  elsif new.collection = 'members' or (tg_op = 'UPDATE' and old.collection = 'members') then
    raise exception 'Seuls le Président et le Vice-Président peuvent ajouter un membre';
  end if;
  return new;
end $$;

drop trigger if exists docs_guard on public.docs;
create trigger docs_guard before insert or update or delete on public.docs
  for each row execute function public.docs_guard();

notify pgrst, 'reload schema';
