-- Inscriptions aux tournois par tout compte connecté avec Discord (pas besoin d'être membre).
-- À coller dans Supabase > SQL Editor > Run (une seule fois).
-- Chaque personne ne peut lire / modifier / supprimer QUE sa propre demande ; les admins/membres les voient via docs (collection 'tnreg').

create or replace function public.tn_has_discord() returns boolean
language sql stable as $$
  select coalesce((auth.jwt() -> 'app_metadata' -> 'providers') ? 'discord', false)
$$;

create or replace function public.tn_reg_get(p_tid text) returns jsonb
language sql security definer stable set search_path = public as $$
  select data from public.docs
   where collection = 'tnreg' and id = left(p_tid, 40) || '__' || auth.uid()::text and auth.uid() is not null
$$;

create or replace function public.tn_reg_set(p_tid text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare k text := left(p_tid, 40) || '__' || auth.uid()::text;
begin
  if auth.uid() is null or not public.tn_has_discord() then return false; end if;
  if p_data is null or length(p_data::text) > 600000 or jsonb_typeof(p_data) <> 'object' then return false; end if;
  insert into public.docs(collection, id, data, updated_at)
    values ('tnreg', k, (p_data - 'status') || jsonb_build_object('tid', left(p_tid, 40), 'uid', auth.uid()::text), now())
  on conflict (collection, id) do update set data = excluded.data, updated_at = now();
  return true;
end $$;

create or replace function public.tn_reg_del(p_tid text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  delete from public.docs where collection = 'tnreg' and id = left(p_tid, 40) || '__' || auth.uid()::text;
  return true;
end $$;

grant execute on function public.tn_reg_get(text) to authenticated;
grant execute on function public.tn_reg_set(text, jsonb) to authenticated;
grant execute on function public.tn_reg_del(text) to authenticated;

-- Recherche d'un compte du site (pour ajouter un joueur à une équipe) : renvoie UNIQUEMENT id, pseudo et photo (jamais l'e-mail).
-- Réservé aux comptes connectés, 2 caractères minimum, 8 résultats max.
create or replace function public.tn_search_accounts(p_q text)
returns table(id uuid, name text, avatar text)
language plpgsql security definer stable set search_path = public as $$
begin
  if auth.uid() is null or length(trim(coalesce(p_q, ''))) < 2 then return; end if;
  return query
  select u.id,
         coalesce(nullif(u.raw_user_meta_data->'custom_claims'->>'global_name',''), nullif(u.raw_user_meta_data->>'full_name',''), nullif(u.raw_user_meta_data->>'name',''), 'Joueur')::text,
         (u.raw_user_meta_data->>'avatar_url')::text
    from auth.users u
   where position(lower(trim(p_q)) in lower(coalesce(u.raw_user_meta_data->'custom_claims'->>'global_name','') || ' ' || coalesce(u.raw_user_meta_data->>'full_name','') || ' ' || coalesce(u.raw_user_meta_data->>'name',''))) > 0
   order by u.created_at desc
   limit 8;
end $$;
grant execute on function public.tn_search_accounts(text) to authenticated;
