// Toute adresse /prive/... (pôle, onglet, membres...) renvoie la page de l'app privée ; l'app lit l'adresse elle-même.
export async function onRequest(ctx) {
  const url = new URL(ctx.request.url);
  if (/\.[a-z0-9]+$/i.test(url.pathname)) return ctx.env.ASSETS.fetch(ctx.request);
  const r = await ctx.env.ASSETS.fetch(new Request(url.origin + "/prive/", { headers: ctx.request.headers }));
  const h = new Headers(r.headers);
  h.set("Cache-Control", "no-cache");
  return new Response(r.body, { status: 200, headers: h });
}
