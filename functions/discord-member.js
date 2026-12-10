// Vérifie que le joueur connecté est bien membre du serveur Discord de la SniR.
// Variables Cloudflare (Settings > Variables and Secrets) : DISCORD_GUILD_ID (identifiant du serveur) et DISCORD_BOT_TOKEN (secret).
// Facultatif : DISCORD_INVITE_URL (lien d'invitation permanent) pour proposer « Rejoindre le Discord ».
// Le bot doit être invité sur le serveur. Appelé par le site avec le jeton de session du joueur (jamais l'e-mail ni d'autres données).
const SUPA = "https://tzcvpazhrudjwesurmfk.supabase.co";
const ANON = "sb_publishable_VYeislJelHRxyU0yEbLoYg_wkum4ONJ"; // clé publique, déjà présente dans le site
const H = { "content-type": "application/json", "cache-control": "no-store" };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });

export async function onRequestPost({ request, env }) {
  if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_GUILD_ID) return J({ state: "not_configured" });
  const tok = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!tok) return J({ state: "auth" }, 401);
  let usr;
  try {
    const u = await fetch(SUPA + "/auth/v1/user", { headers: { apikey: ANON, Authorization: "Bearer " + tok } });
    if (!u.ok) return J({ state: "auth" }, 401);
    usr = await u.json();
  } catch (e) { return J({ state: "error" }, 502); }
  const idn = (usr.identities || []).find((i) => i.provider === "discord");
  const did = idn && idn.identity_data && (idn.identity_data.provider_id || idn.identity_data.sub);
  if (!did || !/^\d{5,25}$/.test(String(did))) return J({ state: "no_discord" });
  try {
    const r = await fetch(`https://discord.com/api/v10/guilds/${encodeURIComponent(env.DISCORD_GUILD_ID)}/members/${did}`, { headers: { Authorization: "Bot " + env.DISCORD_BOT_TOKEN } });
    if (r.status === 200) return J({ state: "member" });
    if (r.status === 404) { const inv = /^https:\/\/(discord\.gg|discord\.com\/invite)\/[A-Za-z0-9_-]+$/.test(env.DISCORD_INVITE_URL || "") ? env.DISCORD_INVITE_URL : ""; return J({ state: "not_member", invite: inv }); }
    return J({ state: "error", code: r.status }, 502);
  } catch (e) { return J({ state: "error" }, 502); }
}
export const onRequest = async (c) => (c.request.method === "POST" ? onRequestPost(c) : new Response("Method Not Allowed", { status: 405 }));
