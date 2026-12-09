-- Sécurise la table docs : seuls les membres liés et les admins y accèdent.
-- À coller dans Supabase > SQL Editor > Run.

create or replace function public.is_member() returns boolean
language sql security definer stable set search_path = public as $$
  select exists(select 1 from public.docs
                where collection = 'members' and data->>'uid' = auth.uid()::text)
$$;

-- Lie le compte connecté à une fiche membre (e-mail + code d'accès), côté serveur.
create or replace function public.claim_member(p_email text, p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare mid text;
begin
  if auth.uid() is null then return false; end if;
  select id into mid from public.docs
   where collection = 'members'
     and coalesce(data->>'uid','') = ''
     and coalesce(data->>'role','') <> 'Président'
     and lower(trim(coalesce(data->>'email',''))) = lower(trim(p_email))
     and upper(regexp_replace(coalesce(data->>'code',''), '[^A-Za-z0-9]', '', 'g'))
       = upper(regexp_replace(coalesce(p_code,''), '[^A-Za-z0-9]', '', 'g'))
     and coalesce(data->>'code','') <> ''
   limit 1;
  if mid is null then return false; end if;
  update public.docs set data = jsonb_set(data, '{uid}', to_jsonb(auth.uid()::text))
   where collection = 'members' and id = mid;
  return true;
end $$;

grant execute on function public.is_member() to authenticated;
grant execute on function public.claim_member(text, text) to authenticated;

drop policy if exists docs_sel on public.docs;
drop policy if exists docs_ins on public.docs;
drop policy if exists docs_upd on public.docs;
drop policy if exists docs_del on public.docs;

-- Membres et admins : accès complet
create policy docs_sel on public.docs for select to authenticated
  using (public.is_member() or public.is_admin()
         or (collection = 'requests' and id = auth.uid()::text));
create policy docs_ins on public.docs for insert to authenticated
  with check (public.is_member() or public.is_admin()
         or (collection = 'requests' and id = auth.uid()::text));
create policy docs_upd on public.docs for update to authenticated
  using (public.is_member() or public.is_admin()
         or (collection = 'requests' and id = auth.uid()::text))
  with check (public.is_member() or public.is_admin()
         or (collection = 'requests' and id = auth.uid()::text));
create policy docs_del on public.docs for delete to authenticated
  using (public.is_member() or public.is_admin()
         or (collection = 'requests' and id = auth.uid()::text));
