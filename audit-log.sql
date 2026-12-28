-- Journal des modifications (« Logs » du pôle Administratif).
-- À coller dans Supabase > SQL Editor > Run (peut être relancé sans risque, aucune donnée n'est effacée).
--  * chaque ajout / modification / suppression dans l'espace privé est enregistré par la base elle-même
--    (impossible à contourner ou à falsifier depuis le navigateur), avec le compte qui l'a fait ;
--  * on garde tous les champs ajoutés, modifiés ou supprimés, avec l'ancienne et la nouvelle valeur (seuls les clés de
--    chiffrement des contrats, les fichiers et les mots de passe sont masqués) ; les espaces personnels ne sont pas suivis ;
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

-- Une ligne du journal : champ, ancienne valeur, nouvelle valeur (clés de chiffrement, mots de passe et fichiers masqués).
create or replace function public.audit_chg(k text, ov jsonb, nv jsonb) returns jsonb
language sql immutable as $$
  select case when k ~* '^(key|iv|files?|token|pass|password|secret|iban)$'
    then jsonb_build_array(jsonb_build_object('k', k, 'h', true))
    else jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('k', k,
      'o', left(case when ov is null then null when jsonb_typeof(ov) = 'string' then ov #>> '{}' else ov::text end, 100),
      'n', left(case when nv is null then null when jsonb_typeof(nv) = 'string' then nv #>> '{}' else nv::text end, 100)))) end;
$$;

create or replace function public.audit_docs() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb; n jsonb; src jsonb; k text; ch jsonb := '[]'::jsonb;
  lab text; c text; i text; cnt int := 0;
begin
  begin
    c := coalesce(new.collection, old.collection);
    i := coalesce(new.id, old.id);
    -- tout est enregistré, sauf les espaces personnels (privés à chaque membre)
    if c = 'perso' then return coalesce(new, old); end if;
    o := case when tg_op = 'INSERT' then null else old.data end;
    n := case when tg_op = 'DELETE' then null else new.data end;
    if tg_op = 'UPDATE' and o is not distinct from n then return new; end if;
    src := coalesce(n, o);
    lab := left(coalesce(src->>'label', src->>'name', src->>'pseudo', src->>'title', src->>'structure',
                         src->>'who', src->>'n', src->>'opp', ''), 120);
    if tg_op = 'UPDATE' and jsonb_typeof(o) = 'object' and jsonb_typeof(n) = 'object' then
      for k in select jsonb_object_keys(o || n) loop
        if o->k is distinct from n->k then
          cnt := cnt + 1;
          exit when cnt > 40;
          ch := ch || public.audit_chg(k, o->k, n->k);
        end if;
      end loop;
    elsif tg_op in ('INSERT', 'DELETE') and jsonb_typeof(src) = 'object' then
      for k in select jsonb_object_keys(src) loop
        cnt := cnt + 1;
        exit when cnt > 40;
        ch := ch || public.audit_chg(k, o->k, n->k);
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

-- Données déjà présentes avant l'installation du journal : une ligne « Déjà présent » par fiche, datée de sa dernière
-- modification (l'auteur et les anciennes versions n'ont jamais été conservés, ils ne peuvent pas être retrouvés).
-- Peut être relancé : une fiche déjà dans le journal n'est pas ajoutée une seconde fois.
insert into public.audit_log (at, uid, coll, doc_id, op, label, ch)
select coalesce(d.updated_at, now()), null, d.collection, d.id, 'EXISTING',
       nullif(left(coalesce(d.data->>'label', d.data->>'name', d.data->>'pseudo', d.data->>'title', d.data->>'structure',
                            d.data->>'who', d.data->>'n', d.data->>'opp', ''), 120), ''),
       case when jsonb_typeof(d.data) = 'object' then (
         select jsonb_agg(public.audit_chg(t.k, null, d.data->t.k)->0)
         from (select jk as k from jsonb_object_keys(d.data) jk limit 40) t) end
from public.docs d
where d.collection <> 'perso'
  and not exists (select 1 from public.audit_log a where a.coll = d.collection and a.doc_id = d.id);

-- Lecture du journal (les plus récentes d'abord) : réservée au Président et au Vice-Président.
-- p_before : date (en millisecondes) de la dernière entrée déjà reçue, pour charger les plus anciennes.
create or replace function public.audit_list(p_limit int default 200, p_before bigint default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.compta_access() then null else coalesce((
    select jsonb_agg(to_jsonb(x) order by x.at desc, x.id desc) from (
      select a.id, (extract(epoch from a.at) * 1000)::bigint as at, a.coll, a.doc_id, a.op, a.label, a.ch,
             coalesce(m.pseudo, case when a.op = 'EXISTING' then 'Avant les logs' when a.uid is null then 'Système' else 'Compte sans fiche membre' end) as who
      from public.audit_log a
      left join lateral (select d.data->>'pseudo' as pseudo from public.docs d
                          where d.collection = 'members' and d.data->>'uid' = a.uid::text limit 1) m on true
      where p_before is null or a.at < to_timestamp(p_before / 1000.0)
      order by a.at desc, a.id desc limit least(greatest(p_limit, 1), 500)
    ) x), '[]'::jsonb) end;
$$;
revoke all on function public.audit_list(int, bigint) from public, anon;
grant execute on function public.audit_list(int, bigint) to authenticated;
