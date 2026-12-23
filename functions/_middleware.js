// L'adresse technique *.pages.dev renvoie vers le vrai site (une seule porte d'entrée : sniresport.com).
export async function onRequest(ctx) {
  const u = new URL(ctx.request.url);
  if (/\.pages\.dev$/i.test(u.hostname)) return Response.redirect("https://sniresport.com" + u.pathname + u.search, 301);
  return ctx.next();
}
