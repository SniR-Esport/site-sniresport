// Sert les images et vidéos envoyées depuis le site (stockées dans Supabase).
// Les anciennes images (dossier _blob/) sont servies telles quelles en repli.
// Les requêtes « Range » sont transmises : nécessaire pour lire / avancer dans une vidéo (surtout sur iPhone).
const SUPABASE = "https://tzcvpazhrudjwesurmfk.supabase.co";
export async function onRequestGet(ctx) {
  const id = [].concat(ctx.params.path).join("/");
  const h = {};
  const rg = ctx.request.headers.get("range");
  if (rg) h.range = rg;
  const r = await fetch(`${SUPABASE}/storage/v1/object/public/assets/${encodeURIComponent(id)}`, { headers: h });
  if (r.ok || r.status === 206) {
    const out = {
      "content-type": r.headers.get("content-type") || "application/octet-stream",
      "cache-control": "public, max-age=31536000, immutable",
      "accept-ranges": "bytes" };
    for (const k of ["content-length", "content-range"]) { const v = r.headers.get(k); if (v) out[k] = v; }
    return new Response(r.body, { status: r.status, headers: out });
  }
  return ctx.next();
}
