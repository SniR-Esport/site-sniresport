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
