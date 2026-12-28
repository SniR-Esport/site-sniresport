-- Bot Discord /vitrine : vitrine SniRDecks d'un joueur retrouvé par son identifiant Discord.
-- À coller UNE fois dans Supabase > SQL Editor. Ne renvoie que le pseudo, l'avatar Discord et les 3 cartes de la vitrine.
create or replace function public.deck_vitrine_discord(p_did text) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare u uuid;
begin
  if p_did is null or p_did !~ '^[0-9]{5,25}$' then return jsonb_build_object('err','id'); end if;
  select i.user_id into u from auth.identities i
   where i.provider='discord' and (i.identity_data->>'provider_id'=p_did or i.identity_data->>'sub'=p_did) limit 1;
  if u is null then return jsonb_build_object('err','nolink'); end if;
  return public._dl_who(u)||jsonb_build_object('v',public._dl_vit(u));
end $$;
revoke all on function public.deck_vitrine_discord(text) from public;
grant execute on function public.deck_vitrine_discord(text) to anon, authenticated;
