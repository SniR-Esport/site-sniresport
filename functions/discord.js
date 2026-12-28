// Bot Discord (commandes slash) hébergé sur Cloudflare Pages : https://sniresport.com/discord
// Lit uniquement les données PUBLIQUES du site. Secret requis (Cloudflare → Variables) : DISCORD_PUBLIC_KEY.
const SUPABASE = "https://tzcvpazhrudjwesurmfk.supabase.co";
const ANON = "sb_publishable_VYeislJelHRxyU0yEbLoYg_wkum4ONJ"; // clé publique (déjà dans le site)
const SITE = "https://sniresport.com";
const COLOR = 0x6c63ff;

const hex = (s) => Uint8Array.from(s.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
async function verify(req, body, pub) {
  const sig = req.headers.get("x-signature-ed25519"), ts = req.headers.get("x-signature-timestamp");
  if (!sig || !ts || !pub) return false;
  const data = new TextEncoder().encode(ts + body);
  for (const alg of [{ name: "Ed25519" }, { name: "NODE-ED25519", namedCurve: "NODE-ED25519" }]) {
    try {
      const key = await crypto.subtle.importKey("raw", hex(pub), alg, false, ["verify"]);
      return await crypto.subtle.verify(alg.name === "Ed25519" ? "Ed25519" : alg, key, hex(sig), data);
    } catch (e) { /* essaie l'autre nom d'algorithme */ }
  }
  return false;
}

const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
function ctx(t) {
  const T = {}, M = {};
  (t.teams || []).forEach((x) => (T[x.id] = x));
  (t.matches || []).forEach((m) => (M[m.id] = m));
  const done = (m) => {
    if (!m) return null;
    const a = num(m.sa), b = num(m.sb);
    if (a == null || b == null || a === b) return null;
    const need = m.bo > 0 ? Math.ceil(m.bo / 2) : 1;
    return Math.max(a, b) >= need ? (a > b ? "a" : "b") : null;
  };
  const slot = (s, d = 0) => {
    if (!s) return null;
    if (s === "bye") return { n: "Exempt", bye: true };
    const k = s.slice(0, 2), id = s.slice(2);
    if (k === "t:") return T[id] ? { n: T[id].name } : null;
    if ((k === "w:" || k === "l:") && d < 30) {
      const m = M[id], w = done(m);
      if (!w) return null;
      const side = k === "w:" ? w : w === "a" ? "b" : "a";
      return slot(side === "a" ? m.a : m.b, d + 1);
    }
    return null;
  };
  const label = (m) => {
    const pre = m.u === "w" ? "WB" : m.u === "l" ? "LB" : m.u === "gf" ? "GF" : m.u === "g" ? "Groupe" : "Match";
    return m.u === "gf" ? `GF ${m.r}` : `${pre} ${m.r || ""}`.trim();
  };
  return { slot, done, label };
}
const dates = (t) => (String(t.date || "").match(/\d{1,2}\s+\S+\s+\d{4}/g) || []).length;

async function load() {
  const r = await fetch(`${SUPABASE}/rest/v1/rpc/public_results`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: "{}" });
  const j = await r.json();
  return (Array.isArray(j.tournois) ? j.tournois : (j.items && j.items[0] && j.items[0].tournois) || []).filter((t) => t && t.name);
}
function pick(list, q) {
  if (q) { const s = q.toLowerCase(); return list.find((t) => t.id === q) || list.find((t) => t.name.toLowerCase().includes(s)); }
  const st = (t) => (t.status === "cours" ? 0 : 1);
  return list.slice().sort((a, b) => st(a) - st(b))[0];
}
const link = (t, tab = "apercu") => `${SITE}/#tournament/${t.id}/${tab}`;
const STAT = { cours: "🟢 En cours", fin: "⚪ Terminé" };
const reply = (embed) => Response.json({ type: 4, data: { embeds: [{ color: COLOR, ...embed }] } });
const say = (content) => Response.json({ type: 4, data: { content, flags: 64 } });

async function command(i) {
  const name = i.data.name, opt = Object.fromEntries((i.data.options || []).map((o) => [o.name, o.value]));
  const list = await load();
  if (!list.length) return say("Aucun tournoi pour le moment.");
  if (name === "tournois") {
    return reply({ title: "Tournois SniR", description: list.slice(0, 15).map((t) => `**[${t.name}](${link(t)})** — ${STAT[t.status] || t.status}${t.date ? " · " + t.date : ""}`).join("\n") });
  }
  const t = pick(list, opt.tournoi);
  if (!t) return say("Tournoi introuvable. Essaie `/tournois` pour voir la liste.");
  const c = ctx(t), ms = (t.matches || []).filter((m) => m.u !== "g" || true);
  const nm = (s) => { const x = c.slot(s); return x ? x.n : "À déterminer"; };
  if (name === "bracket") {
    const played = ms.filter((m) => c.done(m)).length;
    return reply({ title: t.name, url: link(t, "phases"), description: `${STAT[t.status] || t.status}${t.date ? " · " + t.date : ""}\n${played}/${ms.length} matchs joués\n[Voir le bracket](${link(t, "phases")})` });
  }
  if (name === "resultats") {
    const rows = ms.filter((m) => c.done(m)).slice(-8).reverse().map((m) => { const w = c.done(m); return `**${c.label(m)}** · ${w === "a" ? "**" + nm(m.a) + "**" : nm(m.a)} ${m.sa}-${m.sb} ${w === "b" ? "**" + nm(m.b) + "**" : nm(m.b)}`; });
    return reply({ title: `Derniers résultats — ${t.name}`, url: link(t, "matchs"), description: rows.join("\n") || "Aucun match joué pour le moment." });
  }
  if (name === "prochains") {
    const rows = ms.filter((m) => !c.done(m) && c.slot(m.a) && c.slot(m.b) && !c.slot(m.a).bye && !c.slot(m.b).bye).slice(0, 8).map((m) => `**${c.label(m)}** · ${nm(m.a)} vs ${nm(m.b)}${m.dt ? " · " + m.dt : ""}`);
    return reply({ title: `Prochains matchs — ${t.name}`, url: link(t, "matchs"), description: rows.join("\n") || "Aucun match prêt à être joué pour le moment." });
  }
  return say("Commande inconnue.");
}


// /vitrine : capture d'écran de la vitrine SniRDecks du joueur qui tape la commande.
// Variables Cloudflare requises (Settings > Variables and Secrets) : CF_ACCOUNT_ID (texte) et CF_BROWSER_TOKEN (secret, jeton API avec la permission « Browser Rendering - Edit »).
async function vitrine(i, did, env) {
  const hook = `https://discord.com/api/v10/webhooks/${i.application_id}/${i.token}/messages/@original`;
  const text = (content) => fetch(hook, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ content }) });
  try {
    if (!env.CF_ACCOUNT_ID || !env.CF_BROWSER_TOKEN) return await text("Le bot n'est pas encore configuré (capture d'écran).");
    if (!/^\d{5,25}$/.test(did)) return await text("Je n'ai pas pu t'identifier.");
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/browser-rendering/screenshot`, {
      method: "POST",
      headers: { Authorization: "Bearer " + env.CF_BROWSER_TOKEN, "content-type": "application/json" },
      body: JSON.stringify({
        url: `${SITE}/vitrine-image?d=${did}`,
        selector: "#vi-poster",
        viewport: { width: 1200, height: 800, deviceScaleFactor: 1 },
        waitForSelector: { selector: "#vi-ready", timeout: 25000 },
        gotoOptions: { waitUntil: "domcontentloaded", timeout: 30000 }
      })
    });
    if (!r.ok) return await text("Impossible de générer l'image pour le moment, réessaie dans un instant.");
    const png = await r.arrayBuffer();
    // On vérifie que la page a bien trouvé une vitrine (sinon la capture ne contient qu'un message) : on envoie l'image dans tous les cas, mais avec un texte d'aide.
    const fd = new FormData();
    fd.append("payload_json", JSON.stringify({ content: `Vitrine de <@${did}> · ${SITE}/#sniredecks`, attachments: [{ id: 0, filename: "vitrine.png" }], allowed_mentions: { parse: [] } }));
    fd.append("files[0]", new Blob([png], { type: "image/png" }), "vitrine.png");
    await fetch(hook, { method: "PATCH", body: fd });
  } catch (e) { try { await text("Une erreur est survenue, réessaie dans un instant."); } catch (_) {} }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const body = await request.text();
  if (!(await verify(request, body, env.DISCORD_PUBLIC_KEY))) return new Response("signature invalide", { status: 401 });
  const i = JSON.parse(body);
  try {
    if (i.type === 1) return Response.json({ type: 1 });
    if (i.type === 4) { // autocomplétion du nom de tournoi
      const q = String(((i.data.options || []).find((o) => o.focused) || {}).value || "").toLowerCase();
      const list = await load();
      return Response.json({ type: 8, data: { choices: list.filter((t) => t.name.toLowerCase().includes(q)).slice(0, 25).map((t) => ({ name: t.name.slice(0, 100), value: t.id })) } });
    }
    if (i.type === 2 && i.data.name === "vitrine") {
      const did = String((i.member && i.member.user && i.member.user.id) || (i.user && i.user.id) || "");
      context.waitUntil(vitrine(i, did, env));
      return Response.json({ type: 5 }); // « réfléchit… » puis l'image arrive en réponse
    }
    if (i.type === 2) return await command(i);
  } catch (e) { return say("Une erreur est survenue, réessaie dans un instant."); }
  return new Response("ok");
}
export { verify, ctx, command, pick };
