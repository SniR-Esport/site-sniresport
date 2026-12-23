// Aide de l'espace privé : à partir du lien d'une publication X (Twitter), renvoie son image et son texte.
//   GET /api/xpost?u=https://x.com/<compte>/status/<id>  ->  { state:"ok", img:"https://pbs.twimg.com/…", text:"…", date:"AAAA-MM-JJ" }
//   GET /api/xpost?img=<url pbs.twimg.com | video.twimg.com>  ->  les octets de l'image (pour l'envoyer ensuite dans le site)
// Source : api.fxtwitter.com (service public, sans clé). Aucune variable ni clé secrète nécessaire.
const H = { "content-type": "application/json", "cache-control": "no-store" };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const RE = /^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})/i;
const OKH = /^https:\/\/(?:pbs|video)\.twimg\.com\//i;

export async function onRequestGet({ request }) {
  const origin = request.headers.get("origin") || "";
  if (origin && !/^https:\/\/([a-z0-9-]+\.)*(sniresport\.com|pages\.dev)$/i.test(origin)) return J({ state: "forbidden" }, 403);
  const q = new URL(request.url).searchParams;
  const im = q.get("img");
  if (im) {
    if (!OKH.test(im)) return J({ state: "invalid" }, 400);
    let r;
    try { r = await fetch(im, { headers: { "user-agent": "SniREsportSite/1.0" } }); } catch (e) { return J({ state: "error" }, 502); }
    const ct = r.headers.get("content-type") || "";
    if (!r.ok || !/^image\//i.test(ct)) return J({ state: "not_found" }, 502);
    if (+(r.headers.get("content-length") || 0) > 8e6) return J({ state: "too_big" }, 413);
    return new Response(r.body, { headers: { "content-type": ct, "cache-control": "private, max-age=300" } });
  }
  const m = RE.exec(q.get("u") || "");
  if (!m) return J({ state: "invalid" }, 400);
  let d;
  try {
    const r = await fetch("https://api.fxtwitter.com/" + m[1] + "/status/" + m[2], { headers: { "user-agent": "SniREsportSite/1.0", accept: "application/json" } });
    if (!r.ok) return J({ state: "not_found" }, 502);
    d = await r.json();
  } catch (e) { return J({ state: "error" }, 502); }
  const t = (d && d.tweet) || {}, md = t.media || {};
  const ph = (md.photos || [])[0], vd = (md.videos || [])[0];
  let img = (ph && ph.url) || (vd && vd.thumbnail_url) || "";
  if (img && !OKH.test(img)) img = "";
  if (img && /pbs\.twimg\.com\/media\//.test(img) && img.indexOf("?") < 0) img += "?name=large";
  const text = String(t.text || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, 500);
  let date = "";
  const ts = +t.created_timestamp || (t.created_at ? Date.parse(t.created_at) / 1000 : 0);
  if (ts > 0) { try { date = new Date(ts * 1000).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" }); } catch (e) {} }
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) date = "";
  return J({ state: "ok", img, text, date });
}
