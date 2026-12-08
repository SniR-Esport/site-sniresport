/* Lit le peak MMR Rocket League depuis un lien tracker.gg / rocketleague.tracker.network.
   GET /peak?url=<lien du profil>  ->  {mmr:2400} ou {error:"..."} */
const J=(o,s)=>new Response(JSON.stringify(o),{status:s||200,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export async function onRequestGet({request,env}){
  const u=new URL(request.url).searchParams.get("url")||"";
  const m=/(?:tracker\.gg|tracker\.network)\/(?:rocket-league\/)?profile\/(epic|steam|psn|xbl|switch|xbox|playstation)\/([^\/?#]+)/i.exec(u);
  if(!m)return J({error:"lien invalide"},400);
  let pf=m[1].toLowerCase();pf=pf==="xbox"?"xbl":pf==="playstation"?"psn":pf;
  const id=decodeURIComponent(m[2]);
  try{
    const key=env&&env.TRN_API_KEY;
    const r=key
      ?await fetch("https://public-api.tracker.gg/v2/rocket-league/standard/profile/"+pf+"/"+encodeURIComponent(id),{headers:{"TRN-Api-Key":key,"Accept":"application/json"}})
      :await fetch("https://api.tracker.gg/api/v2/rocket-league/standard/profile/"+pf+"/"+encodeURIComponent(id),{headers:{
      "Accept":"application/json","Accept-Language":"fr-FR,fr;q=0.9,en;q=0.8","Origin":"https://rocketleague.tracker.network","Referer":"https://rocketleague.tracker.network/",
      "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"}});
    if(!r.ok)return J({error:(key?"api ":"sans clé ")+r.status},502);
    const j=await r.json(),seg=(j&&j.data&&j.data.segments)||[];
    const pk=s=>{const v=s&&s.stats&&s.stats.peakRating&&Number(s.stats.peakRating.value);return Number.isFinite(v)?v:0};
    const ranked=seg.filter(s=>s.type==="playlist");
    const s3=ranked.find(s=>/doubles 2v2/i.test((s.metadata&&s.metadata.name)||""));
    let mmr=pk(s3);
    if(!mmr)mmr=Math.max(0,...ranked.filter(s=>/ranked/i.test((s.metadata&&s.metadata.name)||"")).map(pk));
    return mmr?J({mmr:Math.round(mmr)}):J({error:"peak introuvable"},404);
  }catch(e){return J({error:"lecture impossible"},502)}
}
