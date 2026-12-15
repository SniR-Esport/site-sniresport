// Renvoie l'image d'aperçu (og:image) d'une page publique, pour afficher une miniature de lien vidéo.
// Lit seulement les premiers Ko de la page ; refuse les adresses locales / IP.
export async function onRequestGet(ctx) {
  const H = { "content-type": "application/json", "cache-control": "public, max-age=86400", "access-control-allow-origin": "*" };
  const out = (o) => new Response(JSON.stringify(o), { headers: H });
  let u;
  try { u = new URL(new URL(ctx.request.url).searchParams.get("u") || ""); } catch (e) { return out({}); }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== "https:" || u.port || !h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || /(^|\.)(localhost|local|internal|lan)$/.test(h)) return out({});
  try {
    const r = await fetch(u.toString(), { headers: { "user-agent": "Mozilla/5.0 (compatible; Twitterbot/1.0; +https://sniresport.com)", accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(6000) });
    if (!r.ok) return out({});
    const rd = r.body.getReader(); let html = "", n = 0; const dec = new TextDecoder();
    while (n < 300000) { const { done, value } = await rd.read(); if (done) break; n += value.length; html += dec.decode(value, { stream: true }); if (/<\/head>/i.test(html)) break; }
    try { rd.cancel(); } catch (e) {}
    const tags = html.match(/<meta\b[^>]*>/gi) || [];
    let img = "";
    for (const k of ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]) {
      for (const t of tags) {
        const p = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(t), c = /content\s*=\s*["']([^"']+)["']/i.exec(t);
        if (p && c && p[1].toLowerCase() === k) { img = c[1].replace(/&amp;/g, "&"); break; }
      }
      if (img) break;
    }
    if (!img) return out({});
    const a = new URL(img, u); if (a.protocol !== "https:") return out({});
    return out({ thumbnail_url: a.toString() });
  } catch (e) { return out({}); }
}
