// Sert les images envoyées depuis le site (stockées dans Supabase).
// Les anciennes images (dossier _blob/) sont servies telles quelles en repli.
const SUPABASE = "https://tzcvpazhrudjwesurmfk.supabase.co";
export async function onRequestGet(ctx) {
  const id = [].concat(ctx.params.path).join("/");
  const r = await fetch(`${SUPABASE}/storage/v1/object/public/assets/${encodeURIComponent(id)}`);
  if (r.ok) {
    return new Response(r.body, { headers: {
      "content-type": r.headers.get("content-type") || "application/octet-stream",
      "cache-control": "public, max-age=31536000, immutable" } });
  }
  return ctx.next();
}
