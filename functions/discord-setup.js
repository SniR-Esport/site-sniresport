// Page d'installation unique : enregistre les commandes slash auprès de Discord.
// Variables Cloudflare requises : DISCORD_APP_ID et DISCORD_BOT_TOKEN (secret). À supprimer après usage.
const o = { name: "tournoi", description: "Nom du tournoi (par défaut : le tournoi en cours)", type: 3, autocomplete: true, required: false };
const CMDS = [
  { name: "tournois", description: "Liste des tournois SniR" },
  { name: "bracket", description: "Lien et état du bracket d'un tournoi", options: [o] },
  { name: "resultats", description: "Derniers résultats d'un tournoi", options: [o] },
  { name: "prochains", description: "Prochains matchs à jouer", options: [o] }
];
export async function onRequest({ env }) {
  const h = { "content-type": "text/plain; charset=utf-8" };
  if (!env.DISCORD_APP_ID || !env.DISCORD_BOT_TOKEN) return new Response("Il manque DISCORD_APP_ID ou DISCORD_BOT_TOKEN dans Cloudflare.", { status: 400, headers: h });
  const r = await fetch(`https://discord.com/api/v10/applications/${env.DISCORD_APP_ID}/commands`, { method: "PUT", headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(CMDS) });
  return new Response(r.ok ? "OK : commandes enregistrées (" + CMDS.map((c) => "/" + c.name).join(", ") + "). Tu peux supprimer DISCORD_BOT_TOKEN de Cloudflare." : "Erreur Discord " + r.status + " : " + (await r.text()).slice(0, 300), { status: r.ok ? 200 : 502, headers: h });
}
