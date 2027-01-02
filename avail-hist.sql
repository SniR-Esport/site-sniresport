-- Historique des disponibilités (page « Disponibilités » d'un pôle) : visible uniquement par le Président et le Vice-Président.
-- À coller dans Supabase > SQL Editor > Run (peut être relancé sans risque, aucune donnée n'est effacée ou modifiée).
-- Nécessite d'avoir déjà lancé audit-log.sql (le journal des modifications) : l'historique vient de là, avec l'auteur,
-- la date et l'ancienne valeur de chaque changement faits depuis l'installation du journal.
create or replace function public.avail_hist(p_pole text, p_week text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.compta_access() then null else coalesce((
    select jsonb_agg(to_jsonb(x) order by x.at, x.id) from (
      select a.id, (extract(epoch from a.at) * 1000)::bigint as at, a.doc_id, a.op,
             case when a.op in ('UPDATE', 'DELETE') and a.old is not null
                  then jsonb_build_object('d', coalesce(a.old->'days', '{}'::jsonb)) end as old,
             coalesce(m.pseudo, case when a.uid is null then 'Système' else 'Compte sans fiche membre' end) as who
      from public.audit_log a
      left join lateral (select d.data->>'pseudo' as pseudo from public.docs d
                          where d.collection = 'members' and d.data->>'uid' = a.uid::text limit 1) m on true
      where a.coll = 'avail' and a.op <> 'EXISTING'
        and a.doc_id like replace(replace(p_pole, '_', '\_'), '%', '\%') || '\_%'
        and right(a.doc_id, length(p_week) + 1) = '_' || p_week
      order by a.at, a.id limit 3000
    ) x), '[]'::jsonb) end;
$$;
revoke all on function public.avail_hist(text, text) from public, anon;
grant execute on function public.avail_hist(text, text) to authenticated;
