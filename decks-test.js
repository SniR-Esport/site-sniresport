/* SniRDecks > onglet « Test » : duels entre joueurs, échange de doublons contre des packs, fusion, classement.
   Toutes les décisions (questions, réponses, gagnant, transfert des cartes) sont prises par le serveur : voir test-duels.sql. */
(function(){
"use strict";
var S=window.SNIRD,el=S.el,box=document.getElementById("dk-test");
var GAMES={
  chifoumi:{n:"Chifoumi",i:"✊",d:"Pierre, feuille, ciseaux. Premier à 3 manches."},
  pays:{n:"Trouve le pays",i:"🌍",d:"Un drapeau, 4 pays. 7 drapeaux, plus tu es rapide, plus tu marques."},
  capitale:{n:"Capitales",i:"🏛️",d:"Une capitale, 4 pays. 7 questions, la vitesse compte."},
  calcul:{n:"Calcul éclair",i:"🧮",d:"7 calculs de tête, la vitesse compte."},
  penalty:{n:"Tirs au but",i:"🥅",d:"Choisis où tu tires et où tu plonges. 5 tirs, puis mort subite."},
  bataille:{n:"Bataille secrète",i:"🃏",d:"5 cartes de 1 à 5, chacune ne sert qu'une fois. La plus forte gagne la manche."},
  nombre:{n:"Nombre mystère",i:"🎯",d:"Un nombre caché entre 1 et 100. Le plus proche gagne. Premier à 3."}};
var PTS={common:1,uncommon:2,rare:4,vrare:8,ultra:20,legendary:40,mythic:100},COST=25;
var tab="duels",sel={game:"chifoumi",stake:1},D=null,home=null,off=0,timer=null,tick=null,sig="",gen=0,pickSel=[],msg="",busy=false,synced={},flags={},pen="",num="",bag={};

var css=document.createElement("style");css.textContent=
"#dk-test{--ok:#3ecf7a;--ko:#ef5b6a}.tt button{-webkit-tap-highlight-color:transparent}.tt-nav{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 22px}.tt-nav button,.tt-seg button{padding:9px 16px;border-radius:10px;border:1px solid var(--bd);background:transparent;color:var(--mu);font:600 14px/1.2 inherit;font-family:inherit;cursor:pointer}.tt-nav button.on,.tt-seg button.on{background:var(--card);color:var(--tx);border-color:var(--ac)}"+
".tt h3{font-size:19px;margin:0 0 6px}.tt p{margin:0 0 12px;color:var(--mu);line-height:1.5}.tt-p{background:var(--card);border:1px solid var(--bd);border-radius:16px;padding:20px;margin-bottom:16px}.tt-2{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:16px;align-items:start}"+
".tt-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;margin:14px 0 18px}.tt-g button{text-align:left;padding:14px;border-radius:12px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);cursor:pointer;font:inherit;display:flex;flex-direction:column;justify-content:flex-start;align-items:flex-start}.tt-g button.on{border-color:var(--ac);box-shadow:inset 0 0 0 1px var(--ac)}.tt-g i{font-style:normal;font-size:26px;display:block;margin-bottom:6px}.tt-g b{display:block;margin-bottom:3px}.tt-g small{color:var(--mu);line-height:1.4;display:block;font-size:13px}"+
".tt-seg{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 10px}.tt-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.tt .btn{font-family:inherit;padding:12px 20px;font-size:15px}.tt .btn:disabled{opacity:.45;cursor:default}.tt .btn.sec{background:var(--bg2);color:var(--tx);border:1px solid var(--bd)}.tt input{width:100%;box-sizing:border-box;padding:12px 14px;border-radius:10px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);font:700 18px/1.2 inherit;font-family:inherit}.tt input.cd{letter-spacing:.25em;text-transform:uppercase;text-align:center;margin-bottom:10px}"+
".tt :focus-visible{outline:2px solid var(--ac);outline-offset:2px}.tt-err{color:var(--ko)!important;font-weight:600}.tt-warn{border:1px solid rgba(239,91,106,.5);background:rgba(239,91,106,.1);border-radius:12px;padding:12px 14px;color:var(--tx)!important}"+
".tt-l{list-style:none;margin:0;padding:0}.tt-l li{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--bd);min-width:0}.tt-l li:first-child{border-top:0}.tt-l .g{flex:1;min-width:0;overflow-wrap:anywhere}.tt-l small{color:var(--mu);display:block}.tt-l .btn{padding:8px 13px;font-size:13px}.tt-l .w{color:var(--ok);font-weight:700}.tt-l .l{color:var(--ko);font-weight:700}.tt-l .me{color:var(--ac)}"+
".tt-av{width:34px;height:34px;border-radius:50%;flex:none;background:var(--bg2);border:1px solid var(--bd);display:grid;place-items:center;font-weight:800;overflow:hidden}.tt-av img{width:100%;height:100%;object-fit:cover}.tt-code{font:900 clamp(38px,11vw,64px)/1 inherit;font-family:inherit;letter-spacing:.16em;text-indent:.16em;color:var(--ac);margin:14px 0 18px}.tt-c{text-align:center}.tt-c .tt-row{justify-content:center}"+
".tt-sc{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;margin-bottom:14px}.tt-sc>div{display:flex;align-items:center;gap:10px;min-width:0}.tt-sc>div:last-child{flex-direction:row-reverse;text-align:right}.tt-sc .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}.tt-sc .nm small{display:block;color:var(--mu);font-weight:500}.tt-sc strong{font-size:30px;font-variant-numeric:tabular-nums;white-space:nowrap}"+
".tt-bar{height:6px;border-radius:9px;background:var(--bg2);overflow:hidden;margin:0 0 22px}.tt-bar i{display:block;height:100%;background:var(--ac);width:100%}.tt-bar.low i{background:var(--ko)}.tt-q{min-height:290px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center}.tt-q p{margin:0}.tt-q h3{font-size:22px;margin:0}.tt-big{font-weight:900;font-size:clamp(34px,8vw,60px);line-height:1.1}.tt-fl{height:150px;max-width:100%;border-radius:10px;box-shadow:0 0 0 1px var(--bd),0 10px 26px rgba(0,0,0,.35)}"+
".tt-o{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:min(560px,100%)}.tt-o button,.tt-m button{padding:15px 12px;border-radius:12px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);font:700 16px/1.25 inherit;font-family:inherit;cursor:pointer;min-height:54px}.tt-o button:hover:not(:disabled),.tt-m button:hover:not(:disabled){border-color:var(--ac)}.tt-o button:disabled,.tt-m button:disabled{cursor:default;opacity:.6}.tt .on2{border-color:var(--ac)!important;box-shadow:inset 0 0 0 1px var(--ac);opacity:1!important}.tt .good{border-color:var(--ok)!important;box-shadow:inset 0 0 0 1px var(--ok);opacity:1!important}.tt .bad{border-color:var(--ko)!important;opacity:1!important}"+
".tt-m{display:flex;flex-wrap:wrap;gap:12px;justify-content:center}.tt-m button{min-width:96px}.tt-m button i{font-style:normal;font-size:38px;display:block;line-height:1.2}.tt-m .cn{min-width:64px;height:92px;font-size:32px}.tt-duo{display:flex;gap:26px;align-items:center;justify-content:center;font-size:56px}.tt-duo small{display:block;font-size:13px;color:var(--mu);margin-top:4px}"+
".tt-pg{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px;margin:16px 0}.tt-pk{position:relative;border:0;background:none;padding:0;cursor:pointer;border-radius:16px;color:inherit;font:inherit;text-align:left}.tt-pk.on{outline:3px solid var(--ac);outline-offset:2px}.tt-pk:disabled{opacity:.4;cursor:default}.tt-st{position:sticky;bottom:12px;z-index:5;box-shadow:0 10px 30px rgba(0,0,0,.4)}.tt-won{display:flex;flex-wrap:wrap;gap:14px;justify-content:center;margin:18px 0}.tt-won>*{width:150px}"+
".tt-qty{display:flex;align-items:center;justify-content:center;gap:4px;margin-top:8px}.tt-qty button{width:34px;height:34px;flex:none;padding:0;border-radius:9px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);font:700 18px/1 inherit;cursor:pointer}.tt-qty button:disabled{opacity:.35;cursor:default}.tt-qty span{min-width:40px;white-space:nowrap;font-size:14px;text-align:center;font-weight:700;font-variant-numeric:tabular-nums}.tt-pts{height:10px;border-radius:9px;background:var(--bg2);overflow:hidden;margin:10px 0}.tt-pts i{display:block;height:100%;background:var(--ac)}"+
"@media(max-width:820px){.tt-2{grid-template-columns:minmax(0,1fr)}}@media(max-width:520px){.tt-p{padding:15px}.tt-g{grid-template-columns:1fr 1fr}.tt-g button{padding:11px}.tt-sc strong{font-size:23px}.tt-pg{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.tt-won>*{width:125px}.tt-fl{height:120px}}";
document.head.appendChild(css);

/* ---------- petits outils ---------- */
function on(){var r=S.route();return r[0]==="sniredecks"&&r[1]==="test"}
function btn(t,cls,f){var b=el("button",cls==null?"btn":cls,t);b.type="button";b.onclick=f;return b}
function P(){var d=el("div","tt-p");for(var i=0;i<arguments.length;i++)if(arguments[i])d.appendChild(arguments[i]);return d}
function add(p){for(var i=1;i<arguments.length;i++)if(arguments[i])p.appendChild(arguments[i]);return p}
function card(id){return S.deck().filter(function(c){return c.id===id})[0]}
function pl(n,w){return n+" "+w+(n>1?"s":"")}
function av(w){var d=el("div","tt-av"),n=(w&&w.n)||"?";if(w&&w.av&&/^https:\/\/cdn\.discordapp\.com\//.test(w.av)){var i=document.createElement("img");i.alt="";i.referrerPolicy="no-referrer";i.src=w.av;i.onerror=function(){d.textContent=n.charAt(0).toUpperCase()};d.appendChild(i)}else d.textContent=n==="SniR Bot"?"🤖":n.charAt(0).toUpperCase();return d}
function stk(s){return s?pl(s,"carte")+" en jeu":"Amical, sans mise"}
function err(e){var m=(e&&(e.message||e.err))||"";return /[À-ÿ]|\.$/.test(m)&&m.length<140?m:"La connexion a échoué. Réessaie."}
/* appel au serveur ; mesure au passage le décalage d'horloge */
function rpc(n,a){var t=Date.now();return S.rpc(n,a).then(function(r){
  if(r.error){if(r.error.code==="PGRST202"||r.error.code==="42883")throw{off:1};throw r.error}
  var v=r.data;if(v&&v.now)off=v.now+(Date.now()-t)/2-Date.now();return v})}
function now(){return Date.now()+off}
function stop(){clearTimeout(timer);clearInterval(tick);timer=tick=null;gen++}
function wrap(){box.textContent="";var w=el("div","tt");box.appendChild(w);return w}
function say(t){var p=el("p","tt-err",t);p.setAttribute("role","alert");return p}
function fail(e){if(!on())return;var w=wrap();
  if(e&&e.off){w.appendChild(el("div","empty","Cette partie ouvre bientôt."));return}
  add(w,P(el("h3",null,"Connexion impossible"),say(err(e)),btn("Réessayer","btn",show)))}
/* bouton qui lance une action : bloqué pendant l'appel, message en cas d'échec */
function act(f){if(busy)return;busy=true;msg="";Promise.resolve().then(f).catch(function(e){if(e&&e.off)return fail(e);msg=err(e);if(D){sig="";draw()}else goHome()}).then(function(){busy=false})}

/* ---------- navigation ---------- */
function show(){
  stop();var r=S.route(),k=r[2]||"";
  if(["duels","echange","fusion","classement"].indexOf(k)>=0)tab=k;else tab="duels";
  wrap().appendChild(el("div","empty","Chargement…"));
  var g=gen;
  S.ready().then(function(){if(g!==gen||!on())return;
    if(S.me().state!=="in"){var w=wrap();add(w,P(el("h3",null,"Connecte-toi pour jouer"),el("p",null,"Les duels, les échanges et la fusion utilisent la collection enregistrée sur ton compte."),btn("Ouvrir mon compte","btn",function(){S.goH("#profil")})));return}
    var m=/^duel-([A-Za-z0-9]{5})$/.exec(k);
    return S.sync().then(function(){if(g!==gen||!on())return;if(m)return peek(m[1]);return load()})}).catch(fail)}
function go(t){S.goH("#sniredecks/test"+(t==="duels"?"":"/"+t))}
function goHome(){D=null;sig="";stop();if(/^duel-/.test(S.route()[2]||"")){tab="duels";try{history.replaceState(null,"","/sniredecks/test"+location.search)}catch(e){}}
  return load()}
function load(){var g=gen;return rpc("duel_home").then(function(h){if(g!==gen||!on())return;if(h.err)throw h;home=h;
  if(h.live&&tab==="duels"&&!D)return open(h.live);if(h.wait&&tab==="duels"&&!D)return open(h.wait.id);
  drawHome();if(tab==="duels")timer=setTimeout(refresh,5000)}).catch(fail)}
/* rafraîchit les invitations sans effacer ce que la personne est en train de taper */
function refresh(){var g=gen;if(!on())return stop();if(document.hidden){timer=setTimeout(refresh,3000);return}
  rpc("duel_home").then(function(h){if(g!==gen||!on())return;var a=JSON.stringify([home.inv,home.live]),b=JSON.stringify([h.inv,h.live]);home=h;
    if(h.live)return open(h.live);if(a!==b&&!box.querySelector("input:focus"))drawHome();timer=setTimeout(refresh,5000)},function(){if(g===gen)timer=setTimeout(refresh,8000)})}
function nav(w){var n=el("div","tt-nav");[["duels","⚔️ Duels"],["echange","🔁 Doublons contre packs"],["fusion","🔥 Fusion"],["classement","🏆 Classement"]].forEach(function(t){var b=btn(t[1],t[0]===tab?"on":"",function(){go(t[0])});if(t[0]===tab)b.setAttribute("aria-current","page");n.appendChild(b)});w.appendChild(n)}
function drawHome(){var w=wrap();nav(w);if(msg){w.appendChild(say(msg));msg=""}
  if(tab==="echange")return trade(w,false);if(tab==="fusion")return trade(w,true);if(tab==="classement")return board(w);duels(w)}

/* ---------- accueil des duels ---------- */
function duels(w){
  home.inv.forEach(function(v){var r=el("div","tt-row");add(r,btn("Voir le défi","btn",function(){act(function(){return peek(v.code)})}),btn("Refuser","btn sec",function(){act(function(){return rpc("duel_quit",{p_id:v.id}).then(goHome)})}));
    add(w,P(el("h3",null,GAMES[v.game].i+" "+v.from.n+" te défie !"),el("p",null,GAMES[v.game].n+" · "+stk(v.stake)),r))});
  var two=el("div","tt-2"),L=el("div"),R=el("div"),g=el("div","tt-g");
  Object.keys(GAMES).forEach(function(k){var x=GAMES[k],b=btn("",k===sel.game?"on":"",function(){sel.game=k;drawHome()});b.setAttribute("aria-pressed",k===sel.game);add(b,el("i",null,x.i),el("b",null,x.n),el("small",null,x.d));g.appendChild(b)});
  var sg=el("div","tt-seg");[[1,"1 carte"],[3,"3 cartes"],[0,"Amical"]].forEach(function(s){var b=btn(s[1],s[0]===sel.stake?"on":"",function(){sel.stake=s[0];drawHome()});b.setAttribute("aria-pressed",s[0]===sel.stake);sg.appendChild(b)});
  var poor=sel.stake>home.total,row=el("div","tt-row"),cb=btn("Créer le duel","btn",function(){create()});cb.disabled=poor;
  add(row,cb,btn("S'entraîner contre le bot","btn sec",function(){act(function(){return rpc("duel_create",{p_game:sel.game,p_stake:0,p_bot:true}).then(enter)})}));
  add(L,P(el("h3",null,"Choisis ton jeu"),g,el("h3",null,"La mise"),sg,
    el("p",null,sel.stake?"Le gagnant prend "+(sel.stake>1?"les 3 cartes de son choix":"la carte de son choix")+" dans la collection du perdant, qui "+(sel.stake>1?"les":"la")+" perd.":"Juste pour le fun : personne ne perd de carte."),
    poor?say("Il te faut au moins "+pl(sel.stake,"carte")+" dans ta collection pour cette mise."):null,row));
  var f=el("form"),i=el("input","cd"),jb=el("button","btn","Rejoindre");i.maxLength=5;i.placeholder="CODE";i.autocomplete="off";i.setAttribute("aria-label","Code du duel");jb.type="submit";add(f,i,jb);
  f.onsubmit=function(e){e.preventDefault();var c=i.value.trim().toUpperCase();if(c.length!==5){i.focus();return}act(function(){return peek(c)})};
  add(R,P(el("h3",null,"Rejoindre un ami"),el("p",null,"Entre le code qu'il t'a envoyé."),f));
  if(home.ops.length){var ul=el("ul","tt-l");home.ops.forEach(function(o){var li=el("li"),d=el("div","g",o.n);d.appendChild(el("small",null,pl(o.w,"victoire")+" · "+pl(o.l,"défaite")));add(li,av(o),d,btn("Défier","btn sec",function(){create(o.id)}));ul.appendChild(li)});
    add(R,P(el("h3",null,"Tes adversaires"),el("p",null,"« Défier » envoie une invitation avec le jeu et la mise choisis."),ul))}
  add(two,L,R);w.appendChild(two);
  if(home.hist.length){var h=el("ul","tt-l");home.hist.forEach(function(x){var li=el("li"),d=el("div","g",GAMES[x.game].n+" contre "+x.op),k=(x.taken||[]).map(function(t){var c=card(t.id);return c?c.n:"Carte"}).join(", ");
      d.appendChild(el("small",null,x.sme+" – "+x.sop+(k?(x.r==="w"?" · Gagné : ":" · Perdu : ")+k:x.stake?"":" · Amical")));add(li,el("span",x.r==="w"?"w":x.r==="l"?"l":"",x.r==="w"?"Victoire":x.r==="l"?"Défaite":"Égalité"),d);h.appendChild(li)});
    w.appendChild(P(el("h3",null,"Tes derniers duels"),h))}}
function create(to){act(function(){return S.sync().then(function(){return rpc("duel_create",{p_game:sel.game,p_stake:sel.stake,p_to:to||null})}).then(enter)})}
function enter(v){if(v.err)throw v;pickSel=[];pen="";num="";sig="";D=v;stop();draw();loop()}
function open(id){return rpc("duel_state",{p_id:id}).then(enter)}
function peek(c){return rpc("duel_peek",{p_code:c}).then(function(v){
  if(v.err){msg=v.err;return goHome()}if(v.mine)return open(v.mine);
  stop();var w=wrap(),x=GAMES[v.game],r=el("div","tt-row");
  add(r,btn(v.stake?"Accepter et jouer "+pl(v.stake,"carte"):"Accepter","btn",function(){act(function(){return S.sync().then(function(){return rpc("duel_join",{p_code:c,p_stake:v.stake})}).then(function(j){if(j.mine)return open(j.mine);enter(j)}).catch(function(e){if(e&&e.off)throw e;msg=err(e);return goHome()})})}),btn("Refuser","btn sec",goHome));
  var warn=el("p",v.stake?"tt-warn":"",v.stake?"Si tu perds, "+v.from.n+" choisit "+pl(v.stake,"carte")+" dans ta collection et tu "+(v.stake>1?"les perds":"la perds")+" pour de bon. Si tu gagnes, c'est toi qui choisis dans la sienne.":"Duel amical : personne ne perd de carte.");
  var p=P(el("div","tt-big",x.i),el("h3",null,v.from.n+" te défie : "+x.n),el("p",null,x.d),warn,v.here?null:el("p",null,v.from.n+" n'est pas sur sa page d'attente pour le moment."),r);p.classList.add("tt-c");w.appendChild(p)})}

/* ---------- déroulement d'un duel ---------- */
function loop(){var g=gen;clearTimeout(timer);if(!D||D.status==="done"||D.status==="cancel")return;
  var d=D.status==="play"?900:D.status==="wait"?2500:3000;
  if(D.status==="play"){var t=D.rd.t0-now();if(!D.rd.q&&t>-300)d=Math.max(60,Math.min(d,t));/* la question arrive pile au départ de la manche */}
  timer=setTimeout(function(){if(g!==gen)return;if(!on()){stop();D=null;return}
    var id=D.id;rpc("duel_state",{p_id:id}).then(function(v){if(g!==gen||!D||D.id!==id)return;if(v.err)throw v;D=v;draw();loop()}).catch(function(){if(g===gen)timer=setTimeout(loop,1500)})},d)}
function move(m){if(!D||D.status!=="play"||D.rd.mine||D._s===D.rd.r)return;var r=D.rd.r,id=D.id,g=gen;D._s=r;D.rd.mine=m;S.snd.start();S.snd.flip();sig="";draw();
  rpc("duel_move",{p_id:id,p_round:r,p_move:m}).then(function(v){if(g!==gen||!D||D.id!==id)return;D=v;draw();loop()}).catch(function(){if(g===gen&&D){D.rd.mine=null;D._s=0;sig="";draw()}})}
function draw(){
  if(!D||!on())return;var rd=D.rd,s=[D.id,D.status,D.hist.length,rd&&rd.r,rd&&!!rd.q,rd&&rd.mine,rd&&rd.opok].join("|");
  if(s===sig)return;var first=sig==="";sig=s;clearInterval(tick);
  var w=wrap();if(msg){w.appendChild(say(msg));msg=""}
  if(D.status==="wait")return waiting(w);
  if(D.status==="cancel"){var p=P(el("h3",null,"Duel annulé"),el("p",null,D.why==="absents"?"Aucun des deux joueurs n'a répondu. Personne ne perd de carte.":D.why==="expire"?"Personne n'a rejoint le duel à temps.":"Ce duel n'existe plus."),btn("Retour","btn",goHome));p.classList.add("tt-c");w.appendChild(p);return}
  w.appendChild(score());
  if(D.status==="play")play(w);else if(D.status==="pick")pick(w);else done(w)}
function score(){var d=el("div","tt-sc"),a=el("div"),b=el("div"),n1=el("div","nm",D.p.n),n2=el("div","nm",D.op.n);n1.appendChild(el("small",null,"Toi"));n2.appendChild(el("small",null,D.bot?"Entraînement":D.stake?"Mise : "+D.stake:"Amical"));add(a,av(D.p),n1);add(b,av(D.op),n2);return add(d,a,el("strong",null,D.sme+" – "+D.sop),b)}
function waiting(w){var u="https://sniresport.com/sniredecks/test/duel-"+D.code,r=el("div","tt-row"),cp=btn("Copier le lien","btn",function(){var ok=function(){cp.textContent="Lien copié"};if(navigator.clipboard)navigator.clipboard.writeText(u).then(ok,function(){window.prompt("Copie ce lien :",u)});else window.prompt("Copie ce lien :",u)});
  add(r,cp,btn("Annuler le duel","btn sec",function(){act(function(){return rpc("duel_quit",{p_id:D.id}).then(goHome)})}));
  var p=P(el("h3",null,GAMES[D.game].i+" "+GAMES[D.game].n+" · "+stk(D.stake)),el("p",null,D.inv?"Invitation envoyée à "+D.inv.n+". Il la voit dans son onglet Test.":"Envoie ce code ou le lien à ton ami."),el("div","tt-code",D.code),r,el("p",null,"Reste sur cette page : le duel démarre dès que ton adversaire accepte."));p.classList.add("tt-c");p.lastChild.style.margin="16px 0 0";w.appendChild(p)}
/* le nom du fichier du drapeau donnerait la réponse : on affiche une copie anonyme */
function flag(k){var i=document.createElement("img");i.className="tt-fl";i.alt="Drapeau à deviner";(flags[k]=flags[k]||fetch("/img/flags/"+k+".svg").then(function(r){return r.blob()}).then(function(b){return URL.createObjectURL(b)})).then(function(u){i.src=u},function(){delete flags[k];i.src="/img/flags/"+k+".svg"});return i}
var CH={p:["✊","Pierre"],f:["✋","Feuille"],c:["✌️","Ciseaux"]},DIR={g:"à gauche",c:"au centre",d:"à droite"};
function face(m){if(m==null)return"💤";if(D.game==="chifoumi")return CH[m][0];return m}
function duo(a,b){var d=el("div","tt-duo"),x=el("div",null,face(a)),y=el("div",null,face(b));x.appendChild(el("small",null,"Toi"));y.appendChild(el("small",null,D.op.n));return add(d,x,y)}
/* résultat de la manche qui vient de finir */
function result(h){var q=el("div","tt-q"),t=h.pme>h.pop?"Manche gagnée !":h.pme<h.pop?"Manche perdue":"Égalité";
  if(h.q.o){t=h.me==null?"Trop tard !":h.me===h.ans?"Bonne réponse ! +"+h.pme:"Raté";
    if(h.q.f)q.appendChild(flag(h.q.f));else q.appendChild(el("div","tt-big",h.q.t));
    add(q,el("h3",null,t),el("p",null,"Réponse : "+h.q.o[+h.ans]+" · "+D.op.n+(h.op==null?" n'a pas répondu":h.op===h.ans?" a trouvé, +"+h.pop:" s'est trompé")))}
  else if(D.game==="penalty"){add(q,el("div","tt-duo",(h.pme?"⚽":"🧤")+" "+(h.pop?"⚽":"🧤")),el("h3",null,h.pme?"But pour toi !":h.me==null?"Tu n'as pas tiré":"Ton tir est arrêté"),
    el("p",null,(h.op!=null?D.op.n+(h.pop?" marque ":" tire ")+DIR[h.op.charAt(0)]+(h.pop?".":", tu l'arrêtes !"):D.op.n+" n'a pas tiré.")+(h.op!=null?" Il a plongé "+DIR[h.op.charAt(1)]+".":"")))}
  else if(D.game==="nombre")add(q,el("div","tt-big",h.ans),el("h3",null,t),el("p",null,"Toi : "+(h.me==null?"rien":h.me)+" · "+D.op.n+" : "+(h.op==null?"rien":h.op)));
  else add(q,duo(h.me,h.op),el("h3",null,t));
  return q}
function play(w){
  var rd=D.rd,p=el("div","tt-p"),bar=el("div","tt-bar"),fi=el("i"),t0=rd.t0,h=D.hist[D.hist.length-1];bar.appendChild(fi);
  var live=!!rd.q&&now()>=t0-250;
  p.appendChild(bar);
  if(!live){if(h)p.appendChild(result(h));else{var c=el("div","tt-q"),n=el("div","tt-big","");add(c,el("h3",null,GAMES[D.game].i+" "+GAMES[D.game].n),el("p",null,GAMES[D.game].d),n);p.appendChild(c)}
    fi.style.width="0";tick=setInterval(function(){var l=t0-now();if(n)n.textContent=l>0?Math.ceil(l/1000):"";if(l<=-250&&rd.q){sig="";draw()}},100)}
  else{p.appendChild(ask(rd));var tk=function(){var k=Math.max(0,Math.min(1,(rd.dl-now())/rd.lim));fi.style.width=k*100+"%";bar.className="tt-bar"+(k<.25?" low":"")};tk();tick=setInterval(tk,100)}
  w.appendChild(p);
  var r=el("div","tt-row");r.style.justifyContent="space-between";add(r,el("span",null,"Manche "+rd.r),btn(D.bot?"Arrêter":"Abandonner","btn sec",function(){var b=this;if(!D.bot&&b.dataset.ok!=="1"){b.dataset.ok="1";b.textContent=D.stake?"Confirmer : tu perds "+pl(D.stake,"carte"):"Confirmer l'abandon";return}act(function(){return rpc("duel_quit",{p_id:D.id}).then(enter)})}));w.appendChild(r)}
function ask(rd){var q=el("div","tt-q"),m=rd.mine,wt=m!=null?(D.bot?"Joué !":rd.opok?"Résultat…":"Joué ! "+D.op.n+" réfléchit…"):rd.opok?D.op.n+" a déjà joué !":"";
  if(rd.q.o){if(rd.q.f)q.appendChild(flag(rd.q.f));else q.appendChild(el("div","tt-big",rd.q.t));if(D.game==="capitale")q.appendChild(el("p",null,"C'est la capitale de quel pays ?"));
    var o=el("div","tt-o");rd.q.o.forEach(function(x,i){var b=btn(x,m===String(i)?"on2":"",function(){move(String(i))});b.disabled=m!=null;o.appendChild(b)});q.appendChild(o)}
  else if(D.game==="chifoumi"){q.appendChild(el("h3",null,"À toi de jouer"));var c=el("div","tt-m");["p","f","c"].forEach(function(k){var b=btn("",m===k?"on2":"",function(){move(k)});add(b,el("i",null,CH[k][0]),el("span",null,CH[k][1]));b.disabled=m!=null;c.appendChild(b)});q.appendChild(c)}
  else if(D.game==="bataille"){q.appendChild(el("h3",null,"Quelle carte joues-tu ?"));var h=el("div","tt-m"),us=rd.used||[];[1,2,3,4,5].forEach(function(k){var b=btn(String(k),"cn"+(m===String(k)?" on2":""),function(){move(String(k))});b.disabled=m!=null||us.indexOf(k)>=0;h.appendChild(b)});q.appendChild(h);
    var ou=rd.opused||[],left=[1,2,3,4,5].filter(function(k){return ou.indexOf(k)<0});q.appendChild(el("p",null,"Il reste à "+D.op.n+" : "+left.join(", ")))}
  else if(D.game==="penalty"){var step=m!=null?2:pen?1:0,sh=m||pen;q.appendChild(el("h3",null,step===0?"⚽ Où tires-tu ?":step===1?"🧤 Et où plonges-tu ?":"Tir "+DIR[sh.charAt(0)]+", plongeon "+DIR[sh.charAt(1)]));
    if(step<2){var z=el("div","tt-m");[["g","↖️","Gauche"],["c","⬆️","Centre"],["d","↗️","Droite"]].forEach(function(k){z.appendChild(add(btn("","",function(){if(!pen){pen=k[0];sig="";draw()}else{var v=pen+k[0];pen="";move(v)}}),el("i",null,k[1]),el("span",null,k[2])))});q.appendChild(z)}}
  else{q.appendChild(el("h3",null,"Un nombre entre 1 et 100"));if(m!=null)q.appendChild(el("div","tt-big",m));else{var f=el("form","tt-row"),i=el("input");i.type="number";i.min=1;i.max=100;i.inputMode="numeric";i.style.width="130px";i.style.textAlign="center";i.value=num;i.setAttribute("aria-label","Ton nombre");i.oninput=function(){num=i.value};var s=el("button","btn","Valider");s.type="submit";add(f,i,s);
    f.onsubmit=function(e){e.preventDefault();var n=Math.floor(+i.value);if(!(n>=1&&n<=100)){i.focus();return}num="";move(String(n))};q.appendChild(f);setTimeout(function(){i.focus({preventScroll:true})},0)}}
  var st=el("p",null,wt||"\u00a0");st.setAttribute("aria-live","polite");q.appendChild(st);return q}

/* ---------- le gagnant choisit ---------- */
function left(p,dl,pre){var f=function(){var s=Math.max(0,Math.round((dl-now())/1000));p.textContent=pre+Math.floor(s/60)+":"+("0"+s%60).slice(-2)};f();tick=setInterval(f,500)}
function pick(w){
  var t=el("p"),n=D.need;
  if(D.win!==D.me){var p=P(el("h3",null,"Défaite"),el("p",null,D.op.n+" choisit "+pl(D.stake,"carte")+" dans ta collection…"),t);p.classList.add("tt-c");w.appendChild(p);left(t,D.pick_dl,"Temps restant : ");return}
  var pg=el("div","tt-pg"),c=D.cards.c,s=D.cards.s,L=[];
  S.deck().forEach(function(k){var a=Math.floor(+c[k.id]||0),b=Math.min(a,Math.floor(+s[k.id]||0));if(b>0)L.push({k:k,s:true,n:b});if(a-b>0)L.push({k:k,s:false,n:a-b})});
  L.sort(function(x,y){return S.ror.indexOf(x.k.q)-S.ror.indexOf(y.k.q)||y.s-x.s||x.k.n.localeCompare(y.k.n)});
  var bar=el("div","tt-p tt-st tt-row"),lb=el("span"),ok=btn("Prendre "+(n>1?"ces cartes":"cette carte"),"btn",function(){act(function(){return rpc("duel_pick",{p_id:D.id,p_cards:pickSel.map(function(x){return{id:x.k.id,s:x.s}})}).then(enter)})});
  var up=function(){lb.textContent=pickSel.length+" / "+n+(pickSel.length?" : "+pickSel.map(function(x){return x.k.n+(x.s?" ✦":"")}).join(", "):"");lb.style.flex="1";ok.disabled=pickSel.length!==n;
    Array.prototype.forEach.call(pg.children,function(b){var x=b._x,q=pickSel.filter(function(y){return y===x}).length;b.classList.toggle("on",q>0);b.setAttribute("aria-pressed",q>0)})};
  pickSel=[];
  L.forEach(function(x){var b=btn("","tt-pk",function(){var q=pickSel.filter(function(y){return y===x}).length;
      if(n===1)pickSel=q?[]:[x];else if(pickSel.length<n&&q<x.n)pickSel.push(x);else pickSel=pickSel.filter(function(y){return y!==x});up()});
    b._x=x;b.setAttribute("aria-label",x.k.n+", "+S.rar[x.k.q].l+(x.s?", brillante":""));b.appendChild(S.card(x.k,{shiny:x.s,count:x.n}));pg.appendChild(b)});
  add(w,add(P(el("h3",null,"🏆 Victoire ! Choisis "+pl(n,"carte")),el("p",null,"C'est la collection de "+D.op.n+". Ce que tu prends, il le perd."+(n>1?" Clique plusieurs fois sur une carte pour en prendre plusieurs exemplaires.":""))),t),pg,add(bar,lb,ok));up();left(t,D.pick_dl,"Sans choix de ta part, le hasard décide dans ")}
function done(w){
  var win=D.win===D.me,tk=D.taken||[],p=P(el("div","tt-big",D.win==null?"🤝":win?"🏆":"💥"),el("h3",null,D.win==null?"Égalité !":win?"Victoire !":"Défaite"));p.classList.add("tt-c");
  if(D.why&&/abandon/.test(D.why))p.appendChild(el("p",null,win?D.op.n+" a abandonné.":"Tu as abandonné."));else if(D.why&&/absent/.test(D.why))p.appendChild(el("p",null,win?D.op.n+" ne répondait plus.":"Tu n'as pas répondu pendant 3 manches."));
  if(tk.length){p.appendChild(el("p",null,(win?"Tu gagnes ":D.op.n+" t'a pris ")+pl(tk.length,"carte")+(/auto/.test(D.why||"")?", au hasard":"")+" :"));var g=el("div","tt-won");tk.forEach(function(t){var c=card(t.id);if(c)g.appendChild(S.card(c,{shiny:t.s}))});p.appendChild(g)}
  else p.appendChild(el("p",null,D.win!=null&&D.stake&&!D.bot?"":"Personne ne perd de carte."));
  if(D.stake&&!synced[D.id]){synced[D.id]=1;S.sync();if(win)S.snd.reveal("legendary")}
  var r=el("div","tt-row");add(r,btn("Revanche","btn",function(){var d=D;act(function(){if(d.bot)return rpc("duel_create",{p_game:d.game,p_stake:0,p_bot:true}).then(enter);
      sel={game:d.game,stake:d.stake};return rpc("duel_home").then(function(h){home=h;var iv=h.inv.filter(function(v){return v.from.n===d.op.n})[0];if(iv)return peek(iv.code);var o=h.ops[0];return S.sync().then(function(){return rpc("duel_create",{p_game:d.game,p_stake:d.stake,p_to:o.id})}).then(enter)})})}),btn("Retour aux duels","btn sec",goHome));
  p.appendChild(r);w.appendChild(p)}

/* ---------- doublons : échange et fusion ---------- */
function trade(w,fu){
  var ds=S.ds(),pt=Math.floor(+ds.c._pt||0),L=S.deck().map(function(c){var n=Math.floor(+ds.c[c.id]||0),s=Math.floor(+ds.s[c.id]||0);return{c:c,n:n-Math.max(1,s)}}).filter(function(x){return x.n>0&&!(fu&&x.c.q==="mythic")});
  L.sort(function(a,b){return S.ror.indexOf(b.c.q)-S.ror.indexOf(a.c.q)||b.n-a.n});bag={};
  var hd=fu?P(el("h3",null,"5 doublons = 1 carte de la rareté au-dessus"),el("p",null,"Choisis 5 doublons de la même rareté : tu les perds et tu reçois une carte au hasard de la rareté supérieure.")):
    P(el("h3",null,COST+" points = 1 pack"),el("p",null,"Commune 1 · Peu commune 2 · Rare 4 · "+S.rar.vrare.l+" 8 · Ultra rare 20 · Légendaire 40 · Mythique 100. Les points en trop sont gardés pour la prochaine fois."),S.limit()?null:el("p",null,"En ce moment les packs sont illimités : ceux que tu gagnes ici serviront quand la limite sera active."));
  hd.appendChild(el("p",null,"Tu gardes toujours au moins un exemplaire de chaque carte, et tes brillantes ne partent jamais."));w.appendChild(hd);
  if(!L.length){w.appendChild(el("div","empty","Pas encore de doublon "+(fu?"à fusionner":"à échanger")+". Ouvre des decks pour en avoir."));return}
  var pg=el("div","tt-pg"),bar=el("div","tt-p tt-st"),lb=el("div"),pr=el("div","tt-pts"),fi=el("i"),row=el("div","tt-row"),ok=btn(fu?"Fusionner":"Échanger","btn",run);pr.appendChild(fi);
  var tot=function(){var n=0,p=0,q=null;L.forEach(function(x){var k=bag[x.c.id]||0;if(k){n+=k;p+=k*PTS[x.c.q];q=x.c.q}});return{n:n,p:p,q:q}};
  var up=function(){var t=tot();L.forEach(function(x){var k=bag[x.c.id]||0;x.t.textContent=k+" / "+x.n;x.m.disabled=!k;x.a.disabled=k>=x.n||(fu&&(t.n>=5||(t.q&&t.q!==x.c.q)))});
    if(fu){lb.textContent=t.n+" / 5"+(t.q?" · "+S.rar[t.q].l:"");fi.style.width=t.n*20+"%";ok.disabled=t.n!==5}
    else{var a=pt+t.p,k=Math.floor(a/COST);lb.textContent=pl(a,"point")+(pt?" (dont "+pt+" gardés)":"")+" → "+pl(k,"pack");fi.style.width=(k?100:a/COST*100)+"%";ok.disabled=k<1}};
  L.forEach(function(x){var d=el("div"),q=el("div","tt-qty");x.m=btn("−","",function(){bag[x.c.id]--;up()});x.a=btn("+","",function(){bag[x.c.id]=(bag[x.c.id]||0)+1;up()});x.m.setAttribute("aria-label","Retirer "+x.c.n);x.a.setAttribute("aria-label","Ajouter "+x.c.n);x.t=el("span");add(q,x.m,x.t,x.a);add(d,S.card(x.c,{count:x.n+1}),q);pg.appendChild(d)});
  row.style.marginTop="10px";add(row,ok);if(!fu)row.appendChild(btn("Tout sélectionner","btn sec",function(){L.forEach(function(x){bag[x.c.id]=x.n});up()}));row.appendChild(btn("Vider","btn sec",function(){bag={};up()}));
  add(w,pg,add(bar,lb,pr,row));up();
  function run(){var p={};Object.keys(bag).forEach(function(k){if(bag[k]>0)p[k]=bag[k]});act(function(){return S.sync().then(function(){return rpc(fu?"deck_fuse":"deck_trade",{p:p})}).then(function(v){if(v.err)throw v;return S.sync().then(function(){
      stop();var w2=wrap();nav(w2);var c=fu&&card(v.id),q=P(el("h3",null,fu?"Fusion réussie !":v.packs>1?v.packs+" packs gagnés !":"1 pack gagné !"),fu?null:el("p",null,"Il te reste "+pl(v.pts,"point")+" pour le prochain."));q.classList.add("tt-c");
      if(c){var g=el("div","tt-won");g.appendChild(S.card(c,{isNew:v.new}));q.appendChild(g);S.snd.start();S.snd.flip();S.snd.reveal(c.q)}
      var r=el("div","tt-row");add(r,btn(fu?"Fusionner encore":"Ouvrir mes packs","btn",function(){if(fu)goHome();else S.goH("#sniredecks/ouvrir")}),btn("Retour","btn sec",goHome));q.appendChild(r);w2.appendChild(q)})})})}}

function board(w){if(!home.top.length){w.appendChild(el("div","empty","Personne n'a encore gagné de duel avec des cartes en jeu. À toi d'ouvrir le bal !"));return}
  var ul=el("ul","tt-l");home.top.forEach(function(x,i){var li=el("li"),d=el("div","g"+(x.me?" me":""),x.n+(x.me?" (toi)":""));d.appendChild(el("small",null,pl(x.l,"défaite")+" · "+pl(x.k,"carte")+" gagnée"+(x.k>1?"s":"")));add(li,el("b",null,["🥇","🥈","🥉"][i]||String(i+1)),av(x),d,el("span","w",pl(x.w,"victoire")));ul.appendChild(li)});
  w.appendChild(P(el("h3",null,"Les meilleurs duellistes"),el("p",null,"Seuls les duels avec des cartes en jeu comptent."),ul))}

window.SNIRTEST={show:function(){if(D&&(D.status==="play"||D.status==="wait"||D.status==="pick")&&!S.route()[2]){sig="";stop();draw();loop();return}D=null;show()}};
})();
