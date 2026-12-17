-- À exécuter UNE FOIS dans Supabase (SQL Editor) : permet à chaque membre de voir, dans son Espace personnel,
-- les collectes qu'il doit encore payer (et seulement les siennes). Ne montre aucune autre donnée de la trésorerie.
create or replace function public.my_dues() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'label', p.data->'label', 'due', p.data->'due',
      'sh', ceil(coalesce((p.data->>'goal')::numeric, 0) / greatest(1, jsonb_array_length(case when jsonb_typeof(p.data->'ppl') = 'array' then p.data->'ppl' else '[]'::jsonb end))),
      'paid', coalesce((select sum((x.data->>'amt')::numeric) from public.docs x
                         where x.collection = 'compta' and x.data->>'k' = 'm' and x.data->>'t' = 'in'
                           and x.data->>'cid' = p.id and x.data->>'pid' = m.id
                           and coalesce((x.data->>'void')::boolean, false) = false), 0))), '[]'::jsonb)
  from public.docs m
  join public.docs p on p.collection = 'compta' and p.data->>'k' = 'p'
  where m.collection = 'members' and m.data->>'uid' = auth.uid()::text
    and jsonb_typeof(p.data->'ppl') = 'array'
    and exists (select 1 from jsonb_array_elements(p.data->'ppl') e where e->>'id' = m.id);
$$;
revoke all on function public.my_dues() from public, anon;
grant execute on function public.my_dues() to authenticated;

-- Cotisations mensuelles du membre connecté (seulement les siennes) : nom, montant, jour, période et mois déjà payés.
create or replace function public.my_monthly() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'label', c.data->'label', 'amt', c.data->'amt', 'day', c.data->'day',
      'start', c.data->'start', 'end', c.data->'end',
      'paid', coalesce((select jsonb_agg(x.data->>'per') from public.docs x
                         where x.collection = 'compta' and x.data->>'k' = 'm' and x.data->>'t' = 'in'
                           and x.data->>'cmid' = c.id and x.data->>'pid' = m.id
                           and coalesce((x.data->>'void')::boolean, false) = false), '[]'::jsonb))), '[]'::jsonb)
  from public.docs m
  join public.docs c on c.collection = 'compta' and c.data->>'k' = 'r' and c.data->>'t' = 'in'
  where m.collection = 'members' and m.data->>'uid' = auth.uid()::text
    and jsonb_typeof(c.data->'ppl') = 'array'
    and exists (select 1 from jsonb_array_elements(c.data->'ppl') e where e->>'id' = m.id);
$$;
revoke all on function public.my_monthly() from public, anon;
grant execute on function public.my_monthly() to authenticated;
