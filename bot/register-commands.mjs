// À lancer UNE fois depuis ton ordinateur pour déclarer les commandes slash :
//   DISCORD_APP_ID=... DISCORD_BOT_TOKEN=... node bot/register-commands.mjs
// Le jeton ne doit jamais être écrit dans un fichier ni envoyé à quiconque.
const { DISCORD_APP_ID: app, DISCORD_BOT_TOKEN: token } = process.env;
if (!app || !token) { console.error("Il faut DISCORD_APP_ID et DISCORD_BOT_TOKEN."); process.exit(1); }
const tn = { name: "tournoi", description: "Nom du tournoi (par défaut : le tournoi en cours)", type: 3, autocomplete: true, required: false };
const cmds = [
  { name: "tournois", description: "Liste des tournois SniR" },
  { name: "bracket", description: "Lien et état du bracket d'un tournoi", options: [tn] },
  { name: "resultats", description: "Derniers résultats d'un tournoi", options: [tn] },
  { name: "prochains", description: "Prochains matchs à jouer", options: [tn] },
  { name: "vitrine", description: "Affiche l'image de ta vitrine SniRDecks" }
];
const r = await fetch(`https://discord.com/api/v10/applications/${app}/commands`, { method: "PUT", headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(cmds) });
console.log(r.status, r.ok ? "Commandes enregistrées." : await r.text());
