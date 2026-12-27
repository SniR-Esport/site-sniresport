-- Tag « Bêta » à vie pour les joueurs qui ont ouvert au moins un deck avant la remise à zéro.
-- La liste est gardée dans public.docs, collection 'deckbeta' (la remise à zéro ne la touche pas).

-- BLOC 1 : le tag apparaît à côté du nom (classements, profils, vitrines)
create or replace function public._dl_who(p uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('n',public._dl_name(p),'av',(select u.raw_user_meta_data->>'avatar_url' from auth.users u where u.id=p and u.raw_user_meta_data->>'avatar_url' like 'https://cdn.discordapp.com/%'))
    || case when exists(select 1 from public.docs where collection='deckbeta' and id=p::text) then '{"b":1}'::jsonb else '{}'::jsonb end $$;

-- BLOC 2 : donne le tag maintenant à tous ceux qui ont déjà ouvert un deck
insert into public.docs(collection,id,data,updated_at)
select 'deckbeta',d.id,'{"b":1}'::jsonb,now() from public.docs d
 where d.collection='deckcol' and public._dl_int(d.data->'c'->>'_pk')>0
on conflict (collection,id) do nothing;

-- BLOC 3 : rattrape ceux qui ouvrent un deck d'ici 16h (à 15h59 heure de Paris, juste avant la remise à zéro)
select cron.schedule('deck-beta-final','59 14 27 12 *',$j$
  insert into public.docs(collection,id,data,updated_at)
  select 'deckbeta',d.id,'{"b":1}'::jsonb,now() from public.docs d
   where d.collection='deckcol' and public._dl_int(d.data->'c'->>'_pk')>0
  on conflict (collection,id) do nothing;
  select cron.unschedule('deck-beta-final');
$j$);
