// Formulaire « Contactez-nous » du site : envoie le message par e-mail à contact@sniresport.com via Resend (https://resend.com).
// Variable Cloudflare à créer (Settings > Variables and Secrets), jamais dans le dépôt :
//   RESEND_API_KEY  (secret)  clé API Resend
//   TURNSTILE_SECRET (secret) clé secrète Cloudflare Turnstile (anti-robot) ; si absente, la vérification est ignorée
// Facultatif : CONTACT_TO (défaut contact@sniresport.com), CONTACT_FROM (défaut « SniR Esport <site@sniresport.com> », adresse d'un domaine validé dans Resend).
const H = { "content-type": "application/json", "cache-control": "no-store" };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("origin") || "";
  if (origin && !/^https:\/\/([a-z0-9-]+\.)*(sniresport\.com|pages\.dev)$/i.test(origin)) return J({ state: "forbidden" }, 403);
  let b;
  try { b = await request.json(); } catch (e) { return J({ state: "invalid" }, 400); }
  // Anti-spam : champ piège rempli ou envoi trop rapide pour un humain → on fait semblant que c'est parti.
  if (clean(b.hp, 50) || Number(b.t) < 2500) return J({ state: "sent" });
  const last = clean(b.name, 60), first = clean(b.first, 60), phone = clean(b.phone, 30), type = clean(b.type, 80), email = clean(b.email, 120), msg = clean(b.message, 4000);
  const name = (first + " " + last).trim();
  if (!last || !first || !type || (phone && !/^[0-9+().\s-]{6,30}$/.test(phone)) || msg.length < 5 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) return J({ state: "invalid" }, 400);
  if (env.TURNSTILE_SECRET) {
    const ts = clean(b.ts, 2100);
    if (!ts) return J({ state: "captcha" }, 400);
    try {
      const fd = new FormData();
      fd.append("secret", env.TURNSTILE_SECRET); fd.append("response", ts);
      const ip = request.headers.get("cf-connecting-ip"); if (ip) fd.append("remoteip", ip);
      const v = await (await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: fd })).json();
      if (!v.success) return J({ state: "captcha" }, 400);
    } catch (e) { return J({ state: "error" }, 502); }
  }
  if (!env.RESEND_API_KEY) return J({ state: "not_configured" });
  const to = env.CONTACT_TO || "contact@sniresport.com";
  const from = env.CONTACT_FROM || "SniR Esport <site@sniresport.com>";
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({
        from, to: [to], reply_to: email,
        subject: "[Site] " + type.replace(/[\r\n]+/g, " ") + " – " + name.replace(/[\r\n]+/g, " "),
        text: "Type : " + type + "\nNom : " + last + "\nPrénom : " + first + "\nE-mail : " + email + "\nTéléphone : " + (phone || "non renseigné") + "\n\n" + msg + "\n\n— Envoyé depuis le formulaire de sniresport.com",
      }),
    });
    if (!r.ok) return J({ state: "error" }, 502);
    return J({ state: "sent" });
  } catch (e) { return J({ state: "error" }, 502); }
}
