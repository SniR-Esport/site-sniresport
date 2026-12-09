-- ===== Résultats du site public (modifiables depuis Paramètres > Résultats du site public) =====
create or replace function public.public_results() returns jsonb
language sql security definer set search_path=public stable as $$
  select data from public.docs where collection='pubres' and id='list'
$$;
grant execute on function public.public_results() to anon, authenticated;
