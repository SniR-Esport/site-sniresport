-- Journal des modifications (« Logs » du pôle Administratif).
-- À coller dans Supabase > SQL Editor > Run (peut être relancé sans risque, aucune donnée n'est effacée).
--  * chaque ajout / modification / suppression dans l'espace privé est enregistré par la base elle-même
--    (impossible à contourner ou à falsifier depuis le navigateur), avec le compte qui l'a fait ;
--  * on garde les champs modifiés, avec l'ancienne et la nouvelle valeur ; ils sont masqués pour la trésorerie,
--    les contrats et les demandes d'accès (seul le fait qu'ils ont changé est noté) ;
--  * seuls le Président, le Vice-Président et l'admin du site peuvent lire le journal ; personne ne peut le modifier ;
--  * les entrées de plus de 2 ans sont effacées automatiquement.
-- Nécessite d'avoir déjà lancé compta.sql (fonction compta_access).

create table if not exists public.audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  uid uuid,
  coll text not null,
  doc_id text not null,
  op text not null,
  label text,
  ch jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
revoke all on sequence public.audit_log_id_seq from anon, authenticated;

create or replace function public.audit_docs() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb; n jsonb; src jsonb; k text; ch jsonb := '[]'::jsonb;
  lab text; c text; i text; hide boolean; ov text; nv text; cnt int := 0;
begin
  begin
    c := coalesce(new.collection, old.collection);
    i := coalesce(new.id, old.id);
    if c not in ('poles','members','events','links','goals','scrimres','valmatch','teaminfo','requests','compta',
                 'tnreg','pubres','rosterarch','avail','sniredecks','concept','msgs','posts','gcmd','grnd','com') then
      return coalesce(new, old);
    end if;
    o := case when tg_op = 'INSERT' then null else old.data end;
    n := case when tg_op = 'DELETE' then null else new.data end;
    if tg_op = 'UPDATE' and o is not distinct from n then return new; end if;
    src := coalesce(n, o);
    lab := left(coalesce(src->>'label', src->>'name', src->>'pseudo', src->>'title', src->>'structure',
                         src->>'who', src->>'n', src->>'opp', ''), 120);
    hide := c in ('compta', 'requests', 'tnreg');
    if tg_op = 'UPDATE' and jsonb_typeof(o) = 'object' and jsonb_typeof(n) = 'object' then
      for k in select jsonb_object_keys(o || n) loop
        if o->k is distinct from n->k then
          cnt := cnt + 1;
          exit when cnt > 40;
          if hide or k ~* '^(key|iv|files?|mail|email|token|pass|password|secret|iban|phone|tel)$' then
            ch := ch || jsonb_build_array(jsonb_build_object('k', k, 'h', true));
          else
            ov := case when o->k is null then null when jsonb_typeof(o->k) = 'string' then o->>k else (o->k)::text end;
            nv := case when n->k is null then null when jsonb_typeof(n->k) = 'string' then n->>k else (n->k)::text end;
            ch := ch || jsonb_build_array(jsonb_build_object('k', k, 'o', left(ov, 100), 'n', left(nv, 100)));
          end if;
        end if;
      end loop;
    end if;
    insert into public.audit_log (uid, coll, doc_id, op, label, ch)
    values (auth.uid(), c, i, tg_op, nullif(lab, ''), case when jsonb_array_length(ch) > 0 then ch end);
    if random() < 0.002 then
      delete from public.audit_log where at < now() - interval '2 years';
    end if;
  exception when others then
    null; -- le journal ne doit jamais empêcher une modification
  end;
  return coalesce(new, old);
end;
$$;

drop trigger if exists audit_docs_t on public.docs;
create trigger audit_docs_t after insert or update or delete on public.docs
  for each row execute function public.audit_docs();

-- Lecture du journal (les plus récentes d'abord) : réservée au Président et au Vice-Président.
create or replace function public.audit_list(p_limit int default 200, p_before bigint default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.compta_access() then null else coalesce((
    select jsonb_agg(to_jsonb(x) order by x.id desc) from (
      select a.id, (extract(epoch from a.at) * 1000)::bigint as at, a.coll, a.doc_id, a.op, a.label, a.ch,
             coalesce(m.pseudo, case when a.uid is null then 'Système' else 'Compte sans fiche membre' end) as who
      from public.audit_log a
      left join lateral (select d.data->>'pseudo' as pseudo from public.docs d
                          where d.collection = 'members' and d.data->>'uid' = a.uid::text limit 1) m on true
      where p_before is null or a.id < p_before
      order by a.id desc limit least(greatest(p_limit, 1), 500)
    ) x), '[]'::jsonb) end;
$$;
revoke all on function public.audit_list(int, bigint) from public, anon;
grant execute on function public.audit_list(int, bigint) to authenticated;
