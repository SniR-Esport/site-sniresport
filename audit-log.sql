-- Journal des modifications (« Logs » du pôle Administratif).
-- À coller dans Supabase > SQL Editor > Run (peut être relancé sans risque, aucune donnée n'est effacée).
--  * chaque ajout / modification / suppression dans l'espace privé est enregistré par la base elle-même
--    (impossible à contourner ou à falsifier depuis le navigateur), avec le compte qui l'a fait ;
--  * on garde tous les champs ajoutés, modifiés ou supprimés, avec l'ancienne et la nouvelle valeur (seuls les clés de
--    chiffrement des contrats, les fichiers et les mots de passe sont masqués) ; les espaces personnels ne sont pas suivis ;
--  * seuls le Président, le Vice-Président et l'admin du site peuvent lire le journal ; personne ne peut le modifier ;
--  * les entrées de plus de 2 ans sont effacées automatiquement ;
--  * PROTECTION : si un compte qui n'est ni Président ni Vice-Président fait plus de 5 modifications (ajouts, changements,
--    suppressions dans l'espace privé) en moins d'une minute, il est bloqué : plus aucune écriture n'est possible pour lui
--    jusqu'à ce que le Président ou le Vice-Président le débloque depuis la page Logs ; ils peuvent aussi, d'un clic,
--    remettre comme avant les modifications qui ont déclenché le blocage.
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
alter table public.audit_log add column if not exists lk boolean not null default true;
alter table public.audit_log add column if not exists old jsonb;
alter table public.audit_log add column if not exists rv boolean not null default false;
create index if not exists audit_log_uid_idx on public.audit_log (uid, at desc);
create index if not exists audit_log_at_idx on public.audit_log (at desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
revoke all on sequence public.audit_log_id_seq from anon, authenticated;

create table if not exists public.write_lock (
  id bigserial primary key,
  uid uuid not null,
  at timestamptz not null default now(),
  n int,
  released boolean not null default false,
  released_at timestamptz
);
alter table public.write_lock add column if not exists ids bigint[];
alter table public.write_lock add column if not exists reverted boolean not null default false;
create index if not exists write_lock_uid_idx on public.write_lock (uid) where not released;
alter table public.write_lock enable row level security;
revoke all on public.write_lock from anon, authenticated;
revoke all on sequence public.write_lock_id_seq from anon, authenticated;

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
  lab text; c text; i text; cnt int := 0; counts boolean; n6 int;
begin
  begin
    c := coalesce(new.collection, old.collection);
    i := coalesce(new.id, old.id);
    -- uniquement l'espace privé (pas les données du site public : decks, quêtes…, ni les espaces personnels)
    if c not in ('poles','members','events','links','goals','scrimres','valmatch','teaminfo','requests','compta','tnreg','pubres','rosterarch','avail','sniredecks','concept','msgs','posts','gcmd','grnd','com') then return coalesce(new, old); end if;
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
    -- compte pour la protection : parties de gestion, sauf un simple changement d'ordre
    counts := c in ('poles','members','events','links','goals','scrimres','valmatch','teaminfo','pubres','rosterarch',
                    'compta','concept','msgs','posts','gcmd','grnd','com','sniredecks')
              and not (tg_op = 'UPDATE' and jsonb_array_length(ch) > 0
                       and not exists (select 1 from jsonb_array_elements(ch) e where e->>'k' not in ('ord', 'order')));
    insert into public.audit_log (uid, coll, doc_id, op, label, ch, lk, old)
    values (auth.uid(), c, i, tg_op, nullif(lab, ''), case when jsonb_array_length(ch) > 0 then ch end, counts,
            case when tg_op in ('UPDATE', 'DELETE') and length(old.data::text) <= 200000 then old.data end);
    if counts and auth.uid() is not null and not public.compta_has(array['Président', 'Vice-Président']) then
      select count(*) into n6 from public.audit_log
        where uid = auth.uid() and lk and at > now() - interval '1 minute';
      if n6 > 5 and not exists (select 1 from public.write_lock where uid = auth.uid() and not released) then
        insert into public.write_lock (uid, n, ids)
        values (auth.uid(), n6, (select array_agg(id) from public.audit_log
                                  where uid = auth.uid() and lk and at > now() - interval '1 minute'));
        insert into public.audit_log (uid, coll, doc_id, op, label, lk)
        values (auth.uid(), 'securite', auth.uid()::text, 'LOCK',
                'Compte bloqué automatiquement : ' || n6 || ' modifications en moins d''une minute', false);
      end if;
    end if;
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
insert into public.audit_log (at, uid, coll, doc_id, op, label, ch, lk)
select coalesce(d.updated_at, now()), null, d.collection, d.id, 'EXISTING',
       nullif(left(coalesce(d.data->>'label', d.data->>'name', d.data->>'pseudo', d.data->>'title', d.data->>'structure',
                            d.data->>'who', d.data->>'n', d.data->>'opp', ''), 120), ''),
       case when jsonb_typeof(d.data) = 'object' then (
         select jsonb_agg(public.audit_chg(t.k, null, d.data->t.k)->0)
         from (select jk as k from jsonb_object_keys(d.data) jk limit 40) t) end, false
from public.docs d
where d.collection in ('poles','members','events','links','goals','scrimres','valmatch','teaminfo','requests','compta','tnreg','pubres','rosterarch','avail','sniredecks','concept','msgs','posts','gcmd','grnd','com')
  and not exists (select 1 from public.audit_log a where a.coll = d.collection and a.doc_id = d.id);

-- Lecture du journal (les plus récentes d'abord) : réservée au Président et au Vice-Président.
-- p_before : date (en millisecondes) de la dernière entrée déjà reçue, pour charger les plus anciennes.
create or replace function public.audit_list(p_limit int default 200, p_before bigint default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.compta_access() then null else coalesce((
    select jsonb_agg(to_jsonb(x) order by x.at desc, x.id desc) from (
      select a.id, (extract(epoch from a.at) * 1000)::bigint as at, a.coll, a.doc_id, a.op, a.label, a.ch, a.rv,
             (not a.rv and (a.op = 'INSERT' or (a.op in ('UPDATE', 'DELETE') and a.old is not null))) as can,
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

-- Blocage : un compte bloqué ne peut plus rien écrire (le Président et le Vice-Président ne sont jamais bloqués).
create or replace function public.write_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from public.write_lock where uid = auth.uid() and not released) then
    raise exception 'Compte bloqué : trop de modifications d''un coup. Contacte le Président.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists write_guard_t on public.docs;
create trigger write_guard_t before insert or update or delete on public.docs
  for each row execute function public.write_guard();

-- Comptes actuellement bloqués (pour la page Logs).
create or replace function public.audit_locks() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.compta_access() then null else coalesce((
    select jsonb_agg(jsonb_build_object('uid', l.uid, 'at', (extract(epoch from l.at) * 1000)::bigint, 'n', l.n,
             'k', coalesce(cardinality(l.ids), 0), 'rev', l.reverted,
             'who', coalesce(m.pseudo, 'Compte sans fiche membre')) order by l.at desc)
    from public.write_lock l
    left join lateral (select d.data->>'pseudo' as pseudo from public.docs d
                        where d.collection = 'members' and d.data->>'uid' = l.uid::text limit 1) m on true
    where not l.released), '[]'::jsonb) end;
$$;
revoke all on function public.audit_locks() from public, anon;
grant execute on function public.audit_locks() to authenticated;

-- Débloquer un compte (Président / Vice-Président / admin).
create or replace function public.audit_unlock(p_uid uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if not public.compta_access() then return false; end if;
  update public.write_lock set released = true, released_at = now() where uid = p_uid and not released;
  -- le compteur repart de zéro : sinon les modifications de la dernière minute re-bloqueraient le compte aussitôt
  update public.audit_log set lk = false where uid = p_uid and lk and at > now() - interval '1 minute';
  select d.data->>'pseudo' into nm from public.docs d
    where d.collection = 'members' and d.data->>'uid' = p_uid::text limit 1;
  insert into public.audit_log (uid, coll, doc_id, op, label, lk)
  values (auth.uid(), 'securite', p_uid::text, 'UNLOCK', 'Compte débloqué : ' || coalesce(nm, 'sans fiche membre'), false);
  return true;
end;
$$;
revoke all on function public.audit_unlock(uuid) from public, anon;
grant execute on function public.audit_unlock(uuid) to authenticated;

-- Remettre comme avant les modifications qui ont déclenché un blocage (Président / Vice-Président / admin).
-- Un ajout est supprimé, une modification est remise à l'ancienne valeur, une suppression est recréée.
create or replace function public.audit_revert(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l record; r record; done int := 0; skipped int := 0; nm text;
begin
  if not public.compta_access() then return null; end if;
  select * into l from public.write_lock where uid = p_uid and not released and not reverted
    order by id desc limit 1;
  if not found then return jsonb_build_object('done', 0, 'skipped', 0); end if;
  for r in select * from public.audit_log
            where id = any(coalesce(l.ids, '{}'::bigint[])) and not rv and op in ('INSERT', 'UPDATE', 'DELETE')
            order by id desc loop
    if r.op = 'INSERT' then
      delete from public.docs where collection = r.coll and id = r.doc_id;
      done := done + 1;
      update public.audit_log set rv = true where id = r.id;
    elsif r.old is not null then
      insert into public.docs (collection, id, data, updated_at) values (r.coll, r.doc_id, r.old, now())
      on conflict (collection, id) do update set data = excluded.data, updated_at = now();
      done := done + 1;
      update public.audit_log set rv = true where id = r.id;
    else
      skipped := skipped + 1;
    end if;
  end loop;
  update public.write_lock set reverted = true where id = l.id;
  select d.data->>'pseudo' into nm from public.docs d
    where d.collection = 'members' and d.data->>'uid' = p_uid::text limit 1;
  insert into public.audit_log (uid, coll, doc_id, op, label, lk)
  values (auth.uid(), 'securite', p_uid::text, 'REVERT',
          'Modifications annulées de ' || coalesce(nm, 'sans fiche membre') || ' : ' || done || ' remises comme avant'
          || case when skipped > 0 then ', ' || skipped || ' impossibles' else '' end, false);
  return jsonb_build_object('done', done, 'skipped', skipped);
end;
$$;
revoke all on function public.audit_revert(uuid) from public, anon;
grant execute on function public.audit_revert(uuid) to authenticated;

-- Remettre UNE entrée du journal comme avant (Président / Vice-Président / admin) :
-- un ajout est supprimé, une modification est remise à l'ancienne valeur, une suppression est recréée.
create or replace function public.audit_restore(p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.compta_access() then return false; end if;
  select * into r from public.audit_log where id = p_id and not rv and op in ('INSERT', 'UPDATE', 'DELETE');
  if not found then return false; end if;
  if r.op = 'INSERT' then
    delete from public.docs where collection = r.coll and id = r.doc_id;
  elsif r.old is not null then
    insert into public.docs (collection, id, data, updated_at) values (r.coll, r.doc_id, r.old, now())
    on conflict (collection, id) do update set data = excluded.data, updated_at = now();
  else
    return false;
  end if;
  update public.audit_log set rv = true where id = r.id;
  insert into public.audit_log (uid, coll, doc_id, op, label, lk)
  values (auth.uid(), 'securite', r.doc_id, 'REVERT',
          'Remis comme avant : ' || case r.op when 'INSERT' then 'ajout' when 'UPDATE' then 'modification' else 'suppression' end
          || ' annulé(e)' || coalesce(' · ' || r.label, ''), false);
  return true;
end;
$$;
revoke all on function public.audit_restore(bigint) from public, anon;
grant execute on function public.audit_restore(bigint) to authenticated;

-- Nettoyage : retire du journal ce qui concerne le site public (decks, quêtes…), enregistré avant cette règle.
delete from public.audit_log where coll not in ('poles','members','events','links','goals','scrimres','valmatch','teaminfo','requests','compta','tnreg','pubres','rosterarch','avail','sniredecks','concept','msgs','posts','gcmd','grnd','com','securite');
