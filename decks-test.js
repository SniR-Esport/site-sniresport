/* SniRDecks > widgets de la page Ouvrir (s'ouvrent dans un panneau) : duels entre joueurs, échange de doublons contre des packs, fusion, classement.
   Toutes les décisions (questions, réponses, gagnant, transfert des cartes) sont prises par le serveur : voir test-duels.sql. */
(function(){
"use strict";
var S=window.SNIRD,el=S.el,box=document.getElementById("dk-test"),snd=function(n){S.snd.ui(n)};
var GAMES={
  chifoumi:{n:"Chifoumi",i:"✊",d:"Pierre, feuille, ciseaux. Premier à 3 manches."},
  pays:{n:"Trouve le pays",i:"🌍",d:"Un drapeau, 4 pays, 5 secondes. De plus en plus dur. À 3 fautes, tu perds."},
  capitale:{old:1,n:"Capitales",i:"🏛️",d:"Une capitale, 4 pays. 7 questions, la vitesse compte."},
  calcul:{n:"Calcul éclair",i:"🧮",d:"Simple au début, puis de plus en plus dur. À 3 fautes, tu perds."},
  penalty:{old:1,n:"Tirs au but",i:"🥅",d:"Choisis où tu tires et où tu plonges. 5 tirs, puis mort subite."},
  bataille:{n:"Bataille secrète",i:"🃏",d:"5 cartes de 1 à 5, chacune ne sert qu'une fois. La plus forte gagne la manche."},
  nombre:{n:"Nombre mystère",i:"🎯",d:"Un nombre caché entre 1 et 100. Le plus proche gagne. Premier à 3."}};
/* old = jeu retiré : plus proposé, gardé seulement pour l'historique et les parties déjà lancées */
var PLAY=Object.keys(GAMES).filter(function(k){return !GAMES[k].old});
/* jeux à 3 vies */
var LIFE={pays:1,calcul:1};
var PTS={common:1,uncommon:2,rare:4,vrare:8,ultra:20,legendary:40,mythic:100},COST=150;
var tab="duels",D=null,home=null,off=0,timer=null,tick=null,sig="",gen=0,st=null,bot=false,msg="",busy=false,synced={},flags={},pen="",num="",bag={};

var css=document.createElement("style");css.textContent=
"#dk-test{--ok:#3ecf7a;--ko:#ef5b6a}.tt button{-webkit-tap-highlight-color:transparent}.tt-seg button{padding:9px 16px;border-radius:10px;border:1px solid var(--bd);background:transparent;color:var(--mu);font:600 14px/1.2 inherit;font-family:inherit;cursor:pointer}.tt-seg button.on{background:var(--card);color:var(--tx);border-color:var(--ac)}"+
".tt h3{font-size:19px;margin:0 0 6px}.tt p{margin:0 0 12px;color:var(--mu);line-height:1.5}.tt-p{background:var(--card);border:1px solid var(--bd);border-radius:16px;padding:20px;margin-bottom:16px}.tt-2{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:16px;align-items:start}"+
".tt-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;margin:14px 0 18px}.tt-g button{text-align:left;padding:14px;border-radius:12px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);cursor:pointer;font:inherit;display:flex;flex-direction:column;justify-content:flex-start;align-items:flex-start}.tt-g button.on{border-color:var(--ac);box-shadow:inset 0 0 0 1px var(--ac)}.tt-g i{font-style:normal;font-size:26px;display:block;margin-bottom:6px}.tt-g b{display:block;margin-bottom:3px}.tt-g small{color:var(--mu);line-height:1.4;display:block;font-size:13px}"+
".tt-seg{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 10px}.tt-ft>span{flex:1}.tt-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.tt .btn{font-family:inherit;padding:12px 20px;font-size:15px}.tt .btn:disabled{opacity:.45;cursor:default}.tt .btn.sec{background:var(--bg2);color:var(--tx);border:1px solid var(--bd)}.tt input{width:100%;box-sizing:border-box;padding:12px 14px;border-radius:10px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);font:700 18px/1.2 inherit;font-family:inherit}.tt input.cd{letter-spacing:.25em;text-transform:uppercase;text-align:center;margin-bottom:10px}"+
".tt :focus-visible{outline:2px solid var(--ac);outline-offset:2px}.tt-err{color:var(--ko)!important;font-weight:600}.tt-warn{border:1px solid rgba(239,91,106,.5);background:rgba(239,91,106,.1);border-radius:12px;padding:12px 14px;color:var(--tx)!important}"+
".tt-l{list-style:none;margin:0;padding:0}.tt-l li{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--bd);min-width:0}.tt-l li:first-child{border-top:0}.tt-l .g{flex:1;min-width:0;overflow-wrap:anywhere}.tt-l small{color:var(--mu);display:block}.tt-l .btn{padding:8px 13px;font-size:13px}.tt-l .w{color:var(--ok);font-weight:700}.tt-l .l{color:var(--ko);font-weight:700}.tt-l .me{color:var(--ac)}"+
".tt-av{width:34px;height:34px;border-radius:50%;flex:none;background:var(--bg2);border:1px solid var(--bd);display:grid;place-items:center;font-weight:800;overflow:hidden}.tt-av img{width:100%;height:100%;object-fit:cover}.tt-code{font:900 clamp(38px,11vw,64px)/1 inherit;font-family:inherit;letter-spacing:.16em;text-indent:.16em;color:var(--ac);margin:14px 0 18px}.tt-c{text-align:center}.tt-c .tt-row{justify-content:center}"+
".tt-sc{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;margin-bottom:14px}.tt-sc>div{display:flex;align-items:center;gap:10px;min-width:0}.tt-sc>div:last-child{flex-direction:row-reverse;text-align:right}.tt-sc .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}.tt-sc .nm small{display:block;color:var(--mu);font-weight:500}.tt-sc strong{font-size:30px;font-variant-numeric:tabular-nums;white-space:nowrap}"+
".tt-hp{display:flex;gap:14px;font-size:20px!important;letter-spacing:1px}.tt-h{position:relative;display:inline-block;width:1.25em;height:1.25em;line-height:1.25em;text-align:center}.tt-h.brk{animation:tth .45s ease-in-out}.tt-h.brk>.off{animation:ttin .4s ease-out .75s both}.tt-h i{position:absolute;inset:0;font-style:normal;animation:ttl .75s cubic-bezier(.5,0,.8,.5) .42s both}.tt-h .l{clip-path:polygon(0 0,50% 0,38% 28%,60% 48%,42% 70%,50% 100%,0 100%)}.tt-h .r{clip-path:polygon(50% 0,100% 0,100% 100%,50% 100%,42% 70%,60% 48%,38% 28%);animation-name:ttr}.tt-hb{font-size:84px;line-height:1.25;margin:-6px 0}.tt-hb .off{opacity:0!important;animation:none!important}@keyframes tth{0%,100%{transform:none}20%{transform:scale(1.35)}40%{transform:scale(1.25) rotate(-9deg)}60%{transform:scale(1.25) rotate(9deg)}80%{transform:scale(1.15) rotate(-5deg)}}@keyframes ttl{0%{transform:none;opacity:1}100%{transform:translate(-55%,75%) rotate(-48deg);opacity:0}}@keyframes ttr{0%{transform:none;opacity:1}100%{transform:translate(55%,75%) rotate(48deg);opacity:0}}@keyframes ttin{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}@keyframes ttpop{0%{transform:scale(1.9);opacity:0}35%{transform:scale(1);opacity:1}100%{transform:scale(1);opacity:1}}@keyframes ttgo{0%{transform:translate(-50%,-50%) scale(.4);opacity:0}30%{transform:translate(-50%,-50%) scale(1.15);opacity:1}65%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(-50%,-50%) scale(1.5);opacity:0}}.tt-gz{position:relative}.tt-n{font-size:clamp(70px,16vw,120px);font-weight:900;line-height:1;color:var(--ac);min-height:1em}.tt-n.p{animation:ttpop .5s ease-out}.tt-go{position:absolute;left:50%;top:42%;z-index:9;pointer-events:none;font-size:clamp(80px,20vw,150px);font-weight:900;color:var(--ac);text-shadow:0 6px 30px rgba(0,0,0,.6);white-space:nowrap;animation:ttgo .75s ease-out both}.tt-bar{height:6px;border-radius:9px;background:var(--bg2);overflow:hidden;margin:0 0 22px}.tt-bar i{display:block;height:100%;background:var(--ac);width:100%}.tt-bar.low i{background:var(--ko)}.tt-q{min-height:290px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center}.tt-q p{margin:0}.tt-q h3{font-size:22px;margin:0}.tt-big{font-weight:900;font-size:clamp(34px,8vw,60px);line-height:1.1}.tt-fl{height:150px;width:auto;max-width:100%;object-fit:contain;filter:drop-shadow(0 0 1px rgba(128,140,170,.9)) drop-shadow(0 6px 14px rgba(0,0,0,.35))}"+
".tt-o{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:min(560px,100%)}.tt-o button,.tt-m button{padding:15px 12px;border-radius:12px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);font:700 16px/1.25 inherit;font-family:inherit;cursor:pointer;min-height:54px}.tt-o button:hover:not(:disabled),.tt-m button:hover:not(:disabled){border-color:var(--ac)}.tt-o button:disabled,.tt-m button:disabled{cursor:default;opacity:.6}.tt .on2{border-color:var(--ac)!important;box-shadow:inset 0 0 0 1px var(--ac);opacity:1!important}.tt .good{border-color:var(--ok)!important;box-shadow:inset 0 0 0 1px var(--ok);opacity:1!important}.tt .bad{border-color:var(--ko)!important;opacity:1!important}"+
".tt-m{display:flex;flex-wrap:wrap;gap:12px;justify-content:center}.tt-m button{min-width:96px}.tt-m button i{font-style:normal;font-size:38px;display:block;line-height:1.2}.tt-m .cn{min-width:64px;height:92px;font-size:32px}.tt-duo{display:flex;gap:26px;align-items:center;justify-content:center;font-size:56px}.tt-duo small{display:block;font-size:13px;color:var(--mu);margin-top:4px}"+
".tt-pg{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px;margin:16px 0;align-items:start}.tt-pk{position:relative;border:0;background:none;padding:0;cursor:pointer;border-radius:16px;color:inherit;font:inherit;text-align:left}.tt-pk.on{outline:3px solid var(--ac);outline-offset:2px}.tt-pk:disabled{opacity:.4;cursor:default}.tt-st{position:sticky;bottom:12px;z-index:5;box-shadow:0 10px 30px rgba(0,0,0,.4)}.tt-won{display:flex;flex-wrap:wrap;gap:14px;justify-content:center;margin:18px 0}.tt-won>*{width:150px}"+
".tt-ts{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:18px}.tt-ts.p5{grid-template-columns:repeat(6,minmax(0,1fr))}.tt-ts.p5>*{grid-column:span 2}.tt-ts.p5>:nth-child(n+4){grid-column:span 3}.tt-tl{background:var(--card);border:1px solid var(--bd);border-radius:16px;padding:16px 18px;min-width:0}button.tt-tl{font:inherit;color:var(--tx);text-align:left;cursor:pointer;transition:border-color .2s,transform .2s}button.tt-tl:hover{border-color:var(--ac);transform:translateY(-3px)}button.tt-tl.on{border-color:var(--ac);box-shadow:inset 0 0 0 1px var(--ac);background:var(--bg2)}button.tt-tl.on strong{color:var(--ac)}.tt h3.tt-bh{margin:4px 0 12px}.tt-tl span{display:block;color:var(--mu);font-size:14px;font-weight:600}.tt-tl strong{display:block;font:italic 900 36px/1.15 system-ui,sans-serif;letter-spacing:-.5px;margin:4px 0;font-variant-numeric:tabular-nums}.tt-tl em{font:600 13px/1 system-ui,sans-serif;color:var(--mu);letter-spacing:0}.tt-tl small{color:var(--mu);font-size:13px}.tt-rl{font:inherit;color:inherit;background:none;border:0;padding:6px 0;margin:-6px 0;cursor:pointer}.tt-rl b{text-underline-offset:3px;text-decoration-thickness:2px}.tt-rl:hover b,.tt-rl:focus-visible b{text-decoration-line:underline;color:var(--ac)!important}.tt-rl:focus-visible{outline:2px solid var(--ac);border-radius:6px}@media(hover:none){.tt-rl b{text-decoration-line:underline}}.tt-tl small b{color:var(--tx);font-weight:800}.tt-nm{display:flex;align-items:center;gap:10px;flex:1;min-width:0;background:none;border:0;color:var(--tx);font:inherit;font-weight:600;cursor:pointer;padding:4px 0;text-align:left}.tt-nm span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tt-nm:hover span{text-decoration:underline}.tt-rk{min-width:34px;text-align:center}.tt-u{width:128px}.tt-nt{font-size:13px;margin:16px 0 0!important}.tt-pf{display:flex;align-items:center;gap:12px;margin-bottom:16px}.tt-pf h3{margin:0;font-size:22px;overflow-wrap:anywhere}.tt-sp{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}.tt-sp span{color:var(--mu);font-size:15px}.tt-ch{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.tt-ch span{display:inline-flex;align-items:center;gap:7px;background:var(--bg2);border-radius:9px;padding:7px 11px;font-size:13px;font-weight:700}.tt-ch i{width:10px;height:10px;border-radius:50%;background:#9ca3af}.tt-ch .r-uncommon i{background:#22c55e}.tt-ch .r-rare i{background:#3b82f6}.tt-ch .r-vrare i{background:#a855f7}.tt-ch .r-ultra i{background:#f472b6}.tt-ch .r-legendary i{background:#f2b822}.tt-ch .r-mythic i{background:#22d3ee}.tt-vg{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px;margin-top:14px}.tt-vc{background:var(--bg2);border:1px solid var(--bd);border-radius:14px;padding:14px;color:var(--tx);font:inherit;cursor:pointer;text-align:left}.tt-vc:hover{border-color:var(--ac)}.tt-vc .tt-pf{margin-bottom:10px}.tt-vh{display:flex;align-items:center;justify-content:space-between;gap:12px}.tt-vh h3{margin:0}.btn.tt-sm{padding:7px 13px;font-size:13px;border-radius:9px;min-height:0}.tt-pod{display:flex;align-items:flex-end;justify-content:center;gap:14px;max-width:660px;margin:26px auto 0;border-bottom:3px solid var(--bd)}.tt-pod>div{width:28%;min-width:0;position:relative}.tt-pod .p1{width:35%;order:2}.tt-pod .p2{order:1}.tt-pod .p3{order:3}.tt-pod .st{--m:#cd7f4a;height:46px;margin-top:14px;border-radius:12px 12px 0 0;display:grid;place-items:center;background:linear-gradient(180deg,color-mix(in srgb,var(--m) 42%,var(--bg2)),var(--bg2));border-top:4px solid var(--m)}.tt-pod .p1 .st{--m:#f2b822;height:104px}.tt-pod .p2 .st{--m:#c3cddd;height:72px}.tt-pod .st b{font:italic 900 30px/1 system-ui,sans-serif;color:var(--m)}.tt-pod .p1 .st b{font-size:52px}.tt-pod .p2 .st b{font-size:38px}.tt-tilt>.dc{transition:transform .5s cubic-bezier(.2,.8,.3,1)}.tt-tilt.on>.dc{transition-duration:.14s;transition-timing-function:ease-out}.tt-glr{position:absolute;inset:0;z-index:6;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .3s}.tt-tilt.on .tt-glr{opacity:1}.tt-pod>div:hover{z-index:2}.tt-case{position:relative;max-width:760px;margin:20px auto 34px;padding:44px 34px 0;border:3px solid #a97b1d;border-bottom:0;border-radius:18px 18px 0 0;background:radial-gradient(70% 60% at 50% 100%,rgba(246,190,70,.16),transparent 70%),linear-gradient(180deg,#1d2747,#0c1124);box-shadow:inset 0 0 0 1px rgba(255,226,150,.35),inset 0 0 60px rgba(0,0,0,.55),0 22px 46px rgba(0,0,0,.45);isolation:isolate}.tt-case:before{content:'';position:absolute;z-index:3;left:-16px;right:-16px;bottom:-24px;height:24px;border-radius:4px 4px 12px 12px;background:linear-gradient(180deg,#f7d57a,#c8901c 22%,#8a6113 70%,#5d410c);box-shadow:0 14px 26px rgba(0,0,0,.5)}.tt-case .tt-pod{margin:0 auto;border-bottom:0;position:relative;z-index:1}.tt-case .lp{position:absolute;inset:0;overflow:hidden;border-radius:14px 14px 0 0;pointer-events:none;display:flex;justify-content:space-around;padding:0 5%}.tt-case .lp i{position:relative;flex:1;display:block;filter:blur(4px)}.tt-case .lp i:before{content:'';position:absolute;left:50%;top:0;width:46px;height:7px;margin-left:-23px;border-radius:0 0 9px 9px;background:#fff3cf;box-shadow:0 0 14px 4px rgba(255,226,150,.75)}.tt-case .lp i:after{content:'';position:absolute;left:-12%;right:-12%;top:5px;bottom:0;background:linear-gradient(180deg,rgba(255,216,130,.42),rgba(255,216,130,.06) 72%,transparent);clip-path:polygon(41% 0,59% 0,100% 100%,0 100%)}.tt-case .gl{position:absolute;inset:0;z-index:2;overflow:hidden;border-radius:14px 14px 0 0;pointer-events:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.22),inset 10px 0 14px -10px rgba(190,220,255,.55),inset -10px 0 14px -10px rgba(190,220,255,.55);background:linear-gradient(112deg,transparent 9%,rgba(255,255,255,.13) 9.2%,rgba(255,255,255,.05) 21%,transparent 21.2%,transparent 24%,rgba(255,255,255,.09) 24.2%,rgba(255,255,255,.04) 28%,transparent 28.2%,transparent 76%,rgba(255,255,255,.08) 76.2%,rgba(255,255,255,.03) 86%,transparent 86.2%)}.tt-case .gl i{position:absolute;top:-10%;bottom:-10%;left:0;width:26%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.2),transparent);transform:translateX(-160%) skewX(-22deg);animation:ttgl 8s ease-in-out 1s infinite}@keyframes ttgl{0%{transform:translateX(-160%) skewX(-22deg)}28%,100%{transform:translateX(520%) skewX(-22deg)}}@media(prefers-reduced-motion:reduce){.tt-case .gl i{animation:none}}@media(max-width:560px){.tt-case{padding:28px 9px 0;margin:14px auto 26px}.tt-case:before{left:-7px;right:-7px;bottom:-18px;height:18px}.tt-case .lp i:before{width:30px;margin-left:-15px;height:5px}}@media(max-width:560px){.tt-pod{gap:7px;margin-top:18px}.tt-pod>div{width:30%}.tt-pod .p1{width:38%}.tt-pod .st{height:34px;margin-top:9px}.tt-pod .p1 .st{height:74px}.tt-pod .p2 .st{height:52px}.tt-pod .st b{font-size:22px}.tt-pod .p1 .st b{font-size:38px}.tt-pod .p2 .st b{font-size:28px}}.tt-vc .tt-won{margin:0;gap:8px;flex-wrap:nowrap;justify-content:flex-start}.tt-vc .tt-won>*{width:calc((100% - 16px)/3)}.tt-qty{display:flex;align-items:center;justify-content:center;gap:4px;margin-top:8px}.tt-qty button{width:34px;height:34px;flex:none;padding:0;border-radius:9px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);font:700 18px/1 inherit;cursor:pointer}.tt-qty button:disabled{opacity:.35;cursor:default}.tt-qty span{min-width:40px;white-space:nowrap;font-size:14px;text-align:center;font-weight:700;font-variant-numeric:tabular-nums}.tt-pts{height:10px;border-radius:9px;background:var(--bg2);overflow:hidden;margin:10px 0}.tt-pts i{display:block;height:100%;background:var(--ac)}"+
".tt-back{background:none;border:0;color:var(--mu);font:600 14px/1 inherit;font-family:inherit;cursor:pointer;padding:8px 0;margin-bottom:12px}.tt-dot{width:9px;height:9px;border-radius:50%;background:var(--ok);display:inline-block;margin-right:7px}.tt-chk{display:flex;gap:9px;align-items:center;color:var(--mu);font-size:14px;margin-top:14px;cursor:pointer}.tt-chk input{width:auto}"+
".tt-md{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}.tt-md button{padding:26px 16px;border-radius:14px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);cursor:pointer;font:inherit}.tt-md button:disabled{cursor:default;opacity:.55}.tt-md i{font-style:normal;font-size:40px;display:block;margin-bottom:8px}.tt-md b{display:block;font-size:19px;margin-bottom:5px}.tt-md small{color:var(--mu);font-size:14px;line-height:1.45;display:block}"+
".tt-tb{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px}.tt-tb .tt-p{margin:0;padding:14px}.tt-tb h3{font-size:16px;display:flex;justify-content:space-between;gap:8px}.tt-tb h3 span{color:var(--mu);font-weight:600}.tt-tb .rdy{border-color:var(--ok)}.tt-sl{display:flex;flex-wrap:wrap;gap:8px;min-height:108px;align-items:flex-start}.tt-sl>*{width:76px}.tt-sl p{width:auto;margin:auto;text-align:center;font-size:14px}.tt-bd{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;justify-content:center}.tt-bd span{font:700 11px/1 inherit;font-family:inherit;padding:5px 7px;border-radius:99px;background:var(--bg2);border:1px solid var(--bd);color:var(--mu)}.tt-bd .d{color:#f0c14b;border-color:rgba(240,193,75,.5)}.tt-bd .a{color:var(--ok);border-color:rgba(62,207,122,.5)}.tt-bd .k{color:var(--ko);border-color:rgba(239,91,106,.5)}.tt-pk .q{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);z-index:7;background:var(--ac);color:#0b1020;font:900 20px/1 inherit;font-family:inherit;border-radius:99px;padding:9px 14px;pointer-events:none}.tt-sl .tt-bd{margin-top:4px}.tt-sl .tt-bd span{font-size:9px;padding:4px 5px}"+
"@media(max-width:820px){.tt-2{grid-template-columns:minmax(0,1fr)}}@media(max-width:520px){.tt-ts,.tt-ts.p5{grid-template-columns:1fr 1fr;gap:8px}.tt-ts.p5>*,.tt-ts.p5>:nth-child(n+4){grid-column:auto}.tt-ts.p5>:last-child{grid-column:1/-1}.tt-tl{padding:12px}.tt-tl strong{font-size:27px}.tt-l .tt-u{display:none}.tt-p{padding:15px}.tt-g{grid-template-columns:1fr 1fr}.tt-g button{padding:11px}.tt-sc strong{font-size:23px}.tt-hp{font-size:14px!important;gap:8px;letter-spacing:0}.tt-pg{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.tt-tb{gap:8px}.tt-tb .tt-p{padding:10px}.tt-sl>*{width:58px}.tt-md button{padding:18px 10px}.tt-won>*{width:125px}.tt-fl{height:120px}}"+
".tt-beta{display:inline-flex;align-items:center;gap:3px;vertical-align:middle;margin-left:3px;padding:1px 6px;border-radius:999px;background:linear-gradient(180deg,#67e8f9,#0fb5d6);color:#03212b;font:800 9px/1.5 system-ui,sans-serif;letter-spacing:.08em;font-style:normal;text-transform:uppercase}.tt-beta i{font:italic 900 11px/1 Georgia,serif;letter-spacing:0;text-transform:none}.tt-lr .tt-nm span.tt-beta,.tt-nm .tt-beta{font-family:system-ui,sans-serif!important;font-size:9px!important;font-weight:800!important;line-height:1.5!important;font-style:normal!important;letter-spacing:.08em!important;color:#03212b!important;overflow:visible;text-decoration:none!important;margin-left:4px}.tt-nm .tt-beta i{font:italic 900 11px/1 Georgia,serif!important;color:#03212b!important}"+
".tt-qr{display:flex;align-items:center;gap:14px;padding:12px 0;border-top:1px solid var(--bd,#2a3350)}.tt-qr:first-child{border-top:0}.tt-qt{flex:1;min-width:0}.tt-qt b{display:block;margin-bottom:8px}.tt-qt small,.tt-mu{color:#8d97b3;font-size:12px}.tt-qbar{height:8px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden;margin-bottom:4px}.tt-qbar i{display:block;height:100%;background:linear-gradient(90deg,#ef4458,#f59e0b,#f6d02f);border-radius:99px}.tt-qr.cl{opacity:.55}.tt-wh{position:relative;width:min(320px,100%);aspect-ratio:1;margin:16px auto;filter:drop-shadow(0 12px 22px rgba(0,0,0,.55))}.tt-wd,.tt-wo{position:absolute;inset:0}.tt-wd svg,.tt-wo svg{width:100%;height:100%;display:block;overflow:visible}.tt-wo{pointer-events:none}.tt-wr{text-align:center;font-weight:700;min-height:20px;margin:6px 0}"+
".tt-lb li{gap:16px;padding:12px 4px}.tt-lr .tt-rn{width:40px;flex:none;text-align:center;font-style:italic;font-weight:800;font-size:22px;color:var(--mu)}.tt-lr .tt-rn.r1{color:#f6cf5a}.tt-lr .tt-rn.r2{color:#cfd6e6}.tt-lr .tt-rn.r3{color:#d08a54}.tt-fr{flex:none;padding:3px;border-radius:16px;background:linear-gradient(145deg,#f6cf5a,#b9852a 55%,#f0c04a);box-shadow:0 0 0 1px #00000055}.tt-fr .tt-av{width:48px;height:48px;border-radius:13px;border:0}.tt-lr .tt-nm{flex-direction:column;align-items:flex-start;gap:2px}.tt-lr .tt-nm span{font-style:italic;font-weight:800;font-size:20px;letter-spacing:.01em}.tt-lr .tt-nm small{color:var(--mu);font-style:normal;font-weight:500;font-size:14px}.tt-lr.me .tt-nm span{color:var(--ac)}.tt-vb{flex:none;text-align:right;line-height:1.05}.tt-vb strong{display:block;font-style:italic;font-weight:900;font-size:28px;letter-spacing:.01em}.tt-vb small{font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--mu)}.tt-lr:hover{background:#ffffff08}@media(max-width:520px){.tt-lb li{gap:10px}.tt-lr .tt-rn{width:26px;font-size:17px}.tt-fr .tt-av{width:40px;height:40px}.tt-lr .tt-nm span{font-size:16px}.tt-vb strong{font-size:22px}}";
document.head.appendChild(css);

/* drapeaux par difficulté : chargés un peu en avance, pour ne pas perdre de temps sur les 5 secondes */
var FL=["fr be ch de es pt it gb us ca br jp cn ma dz tn", "ie nl se gr pl ua tr hr ar mx au kr in sn cm ci dk at za", "no fi ro cz hu eg co cl pe uy jm cu th vn sa qa lb ng ml nz is lu rs al", "bg si sk ba mk ee lv lt mt cy ge am az gh ke mg ga ve ec py ht cr pa id my ph ae jo kz np", "md et ao mz mn fj kg tj tm uz bt bn ki pw vu nr tv sb ws pg km dj er ls sz bw na zm mw rw bi gm sl st sc mu sr gy bz dm kn tl"];
function pre(n){(FL[n]||"").split(" ").forEach(function(k){if(k)getFlag(k)})}

/* ---------- petits outils ---------- */
function on(){var r=S.route();return r[0]==="sniredecks"&&/^(duel|duel-[A-Za-z0-9]{5}|echange|objectifs|fusion|classement|vitrine|joueur)$/.test(r[1]||"")}
function btn(t,cls,f){var b=el("button",cls==null?"btn":cls,t);b.type="button";b.onclick=function(e){if(!/tt-pk|nos/.test(b.className))snd("tap");return f.call(b,e)};return b}
/* couper ou remettre le son, partout dans les duels */
function sndB(){var b=btn("","btn sec nos",function(){S.snd.toggle();t()}),t=function(){var o=S.snd.on();b.textContent=o?"🔊":"🔇";b.title=o?"Son activé":"Son désactivé";b.setAttribute("aria-label",b.title)};t();b.style.padding="12px 14px";return b}
function P(){var d=el("div","tt-p");for(var i=0;i<arguments.length;i++)if(arguments[i])d.appendChild(arguments[i]);return d}
function add(p){for(var i=1;i<arguments.length;i++)if(arguments[i])p.appendChild(arguments[i]);return p}
function card(id){return S.deck().filter(function(c){return c.id===id})[0]}
function pl(n,w){return n+" "+w+(n>1?"s":"")}
function bt(w,b){if(w&&w.b){var t=el("span","tt-beta");t.appendChild(el("i",null,"β"));t.appendChild(document.createTextNode("BÊTA"));t.title="Présent dès le début de SniRDecks";b.appendChild(document.createTextNode(" "));b.appendChild(t)}return b}
function av(w){var d=el("div","tt-av"),n=(w&&w.n)||"?";if(w&&w.av&&/^https:\/\/cdn\.discordapp\.com\//.test(w.av)){var i=document.createElement("img");i.alt="";i.referrerPolicy="no-referrer";i.src=w.av;i.onerror=function(){d.textContent=n.charAt(0).toUpperCase()};d.appendChild(i)}else d.textContent=n==="SniR Bot"?"🤖":n.charAt(0).toUpperCase();return d}
function err(e){var m=(e&&(e.message||e.err))||"";return /[À-ÿ]|\.$/.test(m)&&m.length<140?m:"La connexion a échoué. Réessaie."}
/* appel au serveur ; mesure au passage le décalage d'horloge */
function rpc(n,a){var t=Date.now();return S.rpc(n,a).then(function(r){
  if(r.error){if(r.error.code==="PGRST202"||r.error.code==="42883")throw{off:1};throw r.error}
  var v=r.data;if(v&&v.now)off=v.now+(Date.now()-t)/2-Date.now();return v})}
function now(){return Date.now()+off}
function stop(){clearTimeout(timer);clearInterval(tick);timer=tick=null;gen++}
/* tant qu'un duel est lancé, le panneau se quitte par ses propres boutons (Annuler, Quitter le salon, Abandonner) */
function wrap(){S.lock(!!D&&/^(wait|lobby|play)$/.test(D.status));box.textContent="";var w=el("div","tt");box.appendChild(w);return w}
function say(t){var p=el("p","tt-err",t);p.setAttribute("role","alert");return p}
function fail(e){if(!on())return;var w=wrap();
  if(e&&e.off){w.appendChild(el("div","empty","Cette partie ouvre bientôt."));return}
  add(w,P(el("h3",null,"Connexion impossible"),say(err(e)),btn("Réessayer","btn",show)))}
/* bouton qui lance une action : bloqué pendant l'appel, message en cas d'échec */
function act(f){if(busy)return;busy=true;msg="";Promise.resolve().then(f).catch(function(e){if(e&&e.off)return fail(e);msg=err(e);if(D){sig="";draw();loop()}else goHome()}).then(function(){busy=false})}

/* ---------- navigation ---------- */
function show(){
  stop();var r=S.route(),k=r[1]||"";
  if(k==="echange")k="objectifs";if(["objectifs","fusion","classement","vitrine","joueur"].indexOf(k)>=0)tab=k;else tab="duels";
  wrap().appendChild(el("div","empty","Chargement…"));
  var g=gen;
  S.ready().then(function(){if(g!==gen||!on())return;
    if(S.me().state!=="in"){var w=wrap();add(w,P(el("h3",null,"Connecte-toi pour jouer"),el("p",null,"Les duels, les échanges et la fusion utilisent la collection enregistrée sur ton compte."),btn("Ouvrir mon compte","btn",function(){S.goH("#profil")})));return}
    var m=/^duel-([A-Za-z0-9]{5})$/.exec(k);
    return S.sync().then(function(){if(g!==gen||!on())return;if(tab==="vitrine")return vit();if(tab==="joueur")return prof(r[2]==="moi"?S.me().user.id:r[2]);if(tab==="classement")return boards();if(m)return join(m[1]).catch(function(e){if(e&&e.off)throw e;msg=err(e);return goHome(1)});return load()})}).catch(fail)}
function path(){try{history.replaceState(null,"","/sniredecks/"+(tab==="duels"?"duel":tab)+location.search)}catch(e){}}
function goHome(){D=null;st=null;sig="";stop();path();return load()}
function load(){var g=gen;return rpc("duel_home").then(function(h){if(g!==gen||!on())return;if(h.err)throw h;home=h;
  if(tab==="duels"&&!D){if(h.live)return open(h.live);if(h.wait)return open(h.wait)}
  drawHome();if(tab==="duels")timer=setTimeout(refresh,4000)}).catch(fail)}
/* met à jour la liste des joueurs en ligne sans effacer ce que la personne est en train de taper */
function refresh(){var g=gen;if(!on())return stop();if(document.hidden){timer=setTimeout(refresh,3000);return}
  rpc("duel_home").then(function(h){if(g!==gen||!on())return;home=h;if(h.live)return open(h.live);var o=document.getElementById("tt-on");if(o)online(o);timer=setTimeout(refresh,4000)},function(){if(g===gen)timer=setTimeout(refresh,8000)})}
function drawHome(){var w=wrap();if(msg){w.appendChild(say(msg));msg=""}
  if(tab==="objectifs")return objectifs(w);if(tab==="fusion")return trade(w,true);duels(w)}

/* ---------- 1. un bouton, puis la page d'invitation ---------- */
function duels(w){
  if(bot){w.appendChild(btn("← Retour","tt-back",function(){bot=false;drawHome()}));var g=games(null,function(k){act(function(){return rpc("duel_open",{p_bot:k}).then(function(v){bot=false;enter(v)})})});w.appendChild(P(el("h3",null,"À quoi veux-tu jouer contre le bot ?"),g));return}
  var two=el("div","tt-2"),R=el("div"),ol=el("div");ol.id="tt-on";
  var ck=el("label","tt-chk"),ci=el("input");ci.type="checkbox";ci.checked=!home.hide;ci.onchange=function(){rpc("duel_ping",{p_hide:!ci.checked}).catch(function(){ci.checked=!ci.checked})};add(ck,ci,el("span",null,"M'afficher en ligne auprès des autres joueurs"));
  online(ol);
  var f=el("form"),i=el("input","cd"),jb=el("button","btn sec","Rejoindre");i.maxLength=5;i.placeholder="CODE";i.autocomplete="off";i.setAttribute("aria-label","Code de groupe");jb.type="submit";add(f,i,jb);
  f.onsubmit=function(e){e.preventDefault();var c=i.value.trim().toUpperCase();if(c.length!==5){i.focus();return}act(function(){return join(c)})};
  add(R,P(el("h3",null,"Code de groupe"),el("p",null,"Crée un code et envoie-le à ton pote."),btn("Créer un code","btn",function(){invite(null)}),el("hr"),el("p",null,"On t'a donné un code ?"),f),
    P(el("h3",null,"🤖 Contre le bot"),el("p",null,"Pour t'entraîner, sans cartes en jeu."),btn("Jouer contre le bot","btn sec",function(){bot=true;drawHome()})));
  var hr=R.querySelector("hr");hr.style.cssText="border:0;border-top:1px solid var(--bd);margin:18px 0 14px";
  add(two,P(el("h3",null,"Joueurs en ligne"),el("p",null,"Invite qui tu veux : il reçoit une notification sur le site."),ol,ck),R);w.appendChild(two)}
function online(o){o.textContent="";if(!home.on.length){o.appendChild(el("div","empty","Personne d'autre n'est en ligne pour le moment."));return}
  var ul=el("ul","tt-l");home.on.forEach(function(x){var li=el("li"),d=el("div","g"),b=btn(x.busy?"En duel":"Inviter","btn",function(){invite(x.id)});if(!x.busy)d.appendChild(el("i","tt-dot"));d.appendChild(document.createTextNode(x.n));b.disabled=x.busy;add(li,av(x),d,b);ul.appendChild(li)});o.appendChild(ul)}
function games(mine,f){var g=el("div","tt-g");PLAY.forEach(function(k){var x=GAMES[k],b=btn("",mine===k?"on":"",function(){f(k)});add(b,el("i",null,x.i),el("b",null,x.n),el("small",null,x.d));if(mine!=null)b.disabled=true;g.appendChild(b)});return g}
function invite(id){snd("send");act(function(){return S.sync().then(function(){return rpc("duel_open",{p_to:id})}).then(enter)})}
function enter(v){if(v.err)throw v;pen="";num="";sig="";st=null;D=v;stop();draw();loop()}
function open(id){return rpc("duel_state",{p_id:id}).then(enter)}
function join(c){return S.sync().then(function(){return rpc("duel_join",{p_code:c})}).then(function(v){if(v.err)throw v;path();if(v.mine)return open(v.mine);enter(v)})}

/* ---------- déroulement d'un duel ---------- */
function loop(){var g=gen;clearTimeout(timer);if(!D||D.status==="done"||D.status==="cancel")return;
  var d=D.status==="play"?900:D.status==="lobby"?1100:2000;
  if(D.status==="play"){var t=D.rd.t0-now();if(!D.rd.q&&t>-300)d=Math.max(60,Math.min(d,t));/* la question arrive pile au départ de la manche */}
  timer=setTimeout(function(){if(g!==gen)return;if(!on()){stop();D=null;return}
    var id=D.id;rpc("duel_state",{p_id:id}).then(function(v){if(g!==gen||!D||D.id!==id)return;if(v.err)throw v;D=v;draw();loop()}).catch(function(){if(g===gen)timer=setTimeout(loop,1500)})},d)}
function move(m){if(!D||D.status!=="play"||D.rd.mine||D._s===D.rd.r)return;var r=D.rd.r,id=D.id,g=gen;D._s=r;D.rd.mine=m;snd("put");sig="";draw();
  rpc("duel_move",{p_id:id,p_round:r,p_move:m}).then(function(v){if(g!==gen||!D||D.id!==id)return;D=v;draw();loop()}).catch(function(){if(g===gen&&D){D.rd.mine=null;D._s=0;sig="";draw()}})}
function sounds(){var a=pv,b=pv={id:D.id,s:D.status,ph:D.lb&&D.lb.ph,o:!!(D.lb&&D.lb.opok),h:D.hist.length,n:D.ost?D.ost.length:0};if(!a||a.id!==b.id){if(D.status==="lobby")snd("join");return}
  if(a.s==="wait"&&b.s==="lobby")snd("join");else if(b.s==="lobby"){if(a.ph!==b.ph)snd("ok");else if(b.o&&!a.o)snd("send");else if(b.n>a.n)snd("put");else if(b.n<a.n)snd("take")}
  if(b.h>a.h){var h=D.hist[D.hist.length-1];if(LIFE[D.game]){if(h.pop)snd("heart");else{snd("good");if(h.pme)setTimeout(function(){snd("heartop")},250)}}else snd(h.pme>h.pop?"good":h.pme<h.pop?"bad":"tap")}
  if(a.s!==b.s){if(b.s==="cancel")snd("bad");if(b.s==="done")setTimeout(function(){snd(D&&D.win===D.me?"win":D&&D.win==null?"send":"lose")},b.h>a.h?750:0)}}
function draw(){
  if(!D||!on())return;sounds();var rd=D.rd,lb=D.lb;if(D.status==="lobby"&&lb.ph==="stake"&&st&&st.id===D.id&&box.contains(st.root)&&!msg){st.up();return}
  var s=[D.id,D.status,D.hist.length,rd&&rd.r,rd&&!!rd.q,rd&&rd.mine,rd&&rd.opok,lb&&lb.ph,lb&&lb.mine,lb&&lb.opok,lb&&lb.here,msg].join("|");
  if(s===sig)return;sig=s;clearInterval(tick);
  var w=wrap();if(msg){w.appendChild(say(msg));msg=""}
  if(D.status==="wait")return waiting(w);
  if(D.status==="cancel"){var n=D.op?D.op.n:D.inv?D.inv.n:"Ton adversaire",p=P(el("h3",null,D.why==="refus"?n+" a refusé":"Duel annulé"),el("p",null,D.why==="absents"?"Aucun des deux joueurs n'a répondu. Personne ne perd de carte.":D.why==="expire"?(D.inv?n+" n'a pas répondu à temps.":"Personne n'a rejoint le duel à temps."):D.why==="parti"?"Un joueur a quitté le salon. Personne ne perd de carte.":D.why==="refus"?"Tu peux inviter quelqu'un d'autre.":"Ce duel n'existe plus."),btn("Retour","btn",function(){goHome(1)}));p.classList.add("tt-c");w.appendChild(p);return}
  w.appendChild(score());
  if(D.hist.length){var ak=D.id+":"+D.hist.length;setTimeout(function(){shown=ak},0)}
  if(D.status==="lobby")(lb.ph==="mode"?mode:lb.ph==="stake"?stakes:vote)(w);else if(D.status==="play")play(w);else done(w)}
function hearts(){var h=D.hist[D.hist.length-1],k=D.id+":"+D.hist.length,nw=h&&shown!==k,d=el("strong","tt-hp"),a=lives(D.sop,nw&&h.pop>0),b=lives(D.sme,nw&&h.pme>0);a.setAttribute("role","img");b.setAttribute("role","img");a.setAttribute("aria-label","Tes fautes : "+D.sop+" sur 3");b.setAttribute("aria-label","Fautes de "+D.op.n+" : "+D.sme+" sur 3");return add(d,a,b)}
function score(){var d=el("div","tt-sc"),a=el("div"),b=el("div"),n1=el("div","nm",D.p.n),n2=el("div","nm",D.op.n);n1.appendChild(el("small",null,"Toi"));n2.appendChild(el("small",null,D.bot?"Entraînement":D.mode==="c"?"Compétitif":D.mode==="f"?"Pour le fun":"Adversaire"));add(a,av(D.p),n1);add(b,av(D.op),n2);return add(d,a,LIFE[D.game]&&D.status!=="lobby"?hearts():el("strong",null,D.status==="lobby"?"VS":D.sme+" – "+D.sop),b)}
function waiting(w){var u="https://sniresport.com/sniredecks/duel-"+D.code,r=el("div","tt-row"),cp=btn("Copier le lien","btn",function(){var ok=function(){cp.textContent="Lien copié"};if(navigator.clipboard)navigator.clipboard.writeText(u).then(ok,function(){window.prompt("Copie ce lien :",u)});else window.prompt("Copie ce lien :",u)});
  add(r,cp,btn("Annuler","btn sec",function(){act(function(){return rpc("duel_quit",{p_id:D.id}).then(function(){return goHome(1)})})}));
  if(D.inv)r.removeChild(cp);
  var p=P(D.inv?av(D.inv):null,el("h3",null,D.inv?"En attente de "+D.inv.n+"…":"Ton code de groupe"),el("p",null,D.inv?"Il a reçu une notification sur le site et a 1 min 30 pour répondre.":"Envoie ce code ou le lien à ton pote."),D.inv?null:el("div","tt-code",D.code),r,el("p",null,"Reste sur cette page : le salon s'ouvre dès qu'il accepte."));if(D.inv)p.firstChild.style.margin="0 auto 12px";p.classList.add("tt-c");p.lastChild.style.margin="16px 0 0";w.appendChild(p)}
/* ---------- 2. le salon : compétitif ou fun, mises, vote ---------- */
function lob(a,v){var g=gen,id=D.id;return rpc("duel_lobby",{p_id:id,p_act:a,p_val:v}).then(function(x){if(g!==gen||!D||D.id!==id)return;if(x.err)throw x;D=x;draw();loop()}).catch(function(e){if(g!==gen)return;msg=err(e);sig="";if(st)st=null;draw();loop()})}
function leave(){var r=el("div","tt-row");r.style.justifyContent="space-between";r.className="tt-row tt-ft";add(r,el("span",null,D.lb.here?"":"⏳ "+D.op.n+" ne répond plus…"),sndB(),btn("Quitter le salon","btn sec",function(){act(function(){return rpc("duel_quit",{p_id:D.id}).then(function(){return goHome(1)})})}));return r}
function mode(w){var m=D.lb.mine,g=el("div","tt-md");[["c","🏆","Compétitif","Chacun mise de 1 à 10 cartes. Le gagnant prend la mise de l'autre."],["f","🎉","Pour le fun","Aucune carte en jeu."]].forEach(function(x){var b=btn("",m===x[0]?"on2":"",function(){D.lb.mine=x[0];sig="";draw();lob("mode",x[0])});b.disabled=m!=null;g.appendChild(add(b,el("i",null,x[1]),el("b",null,x[2]),el("small",null,x[3])))});
  var p=P(el("h3",null,"Vous jouez comment ?"),el("p",null,"Le compétitif demande l'accord des deux joueurs. Sinon, c'est pour le fun."),g,el("p",null,m!=null?"En attente du choix de "+D.op.n+"…":D.lb.opok?D.op.n+" a déjà choisi.":"\u00a0"));p.classList.add("tt-c");p.lastChild.setAttribute("aria-live","polite");add(w,p,leave())}
function vote(w){var m=D.lb.mine,t=el("p"),n=D.lb.note;
  if(n)w.appendChild(el("p",null,n==="vide"?"L'un de vous n'a pas de carte à miser : ce sera pour le fun.":"Vous n'étiez pas d'accord : ce sera pour le fun, sans carte en jeu."));
  if(D.mode==="c")w.appendChild(pot());
  add(w,P(el("h3",null,"Vote pour le jeu"),el("p",null,"Même vote : on joue à ce jeu. Votes différents : tirage au sort entre tous les jeux."),games(m,function(k){D.lb.mine=k;sig="";draw();lob("vote",k)}),el("p",null,m!=null?"Voté ! En attente de "+D.op.n+"…":D.lb.opok?D.op.n+" a déjà voté.":"\u00a0"),t),leave());
  var f=function(){t.textContent="Fin du vote dans "+Math.max(0,Math.ceil((D.lb.vdl-now())/1000))+" s"};f();tick=setInterval(f,300)}
function key(x){return x.id+(x.s?"*":"")}
function mini(x,b){var d=el("div"),c=card(x.id);if(!c)return d;d.appendChild(S.card(c,{shiny:x.s}));if(b)d.appendChild(b);return d}
function pot(){var g=el("div","tt-tb");[["Ta mise",D.mst],["Mise de "+D.op.n,D.ost]].forEach(function(z){var h=el("h3",null,z[0]);h.appendChild(el("span",null,pl(z[1].length,"carte")));var l=el("div","tt-sl");z[1].forEach(function(x){l.appendChild(mini(x))});g.appendChild(P(h,l))});return g}
/* choix des mises : la grille est dessinée une fois, puis seules les parties qui changent sont mises à jour */
function stakes(w){
  var root=el("div"),me=S.ds(),mine=D.mst.slice(),op=null,view="me",want=D.lb.mw.slice(),sent=null,fly=false;
  st={id:D.id,root:root,up:function(){}};
  var tb=el("div","tt-tb"),A=el("div","tt-p"),B=el("div","tt-p"),seg=el("div","tt-seg"),pg=el("div","tt-pg"),bar=el("div","tt-p tt-st tt-row"),lb=el("span"),ok=btn("Valider les mises","btn",function(){var o=!D.lb.ok;D.lb.ok=o;snd(o?"ok":"take");up();lob("ok",{on:o,v:D.lb.v})}),lv=el("div");lb.style.flex="1";lb.setAttribute("aria-live","polite");add(bar,lb,ok);
  var b1=btn("Mes cartes","",function(){view="me";grid()}),b2=btn("Cartes de "+D.op.n,"",function(){view="op";grid()}),info=el("p");add(seg,b1,b2);
  function own(o,id){return Math.floor(+(o&&o.c&&o.c[id])||0)}
  function shy(o,id){return Math.min(own(o,id),Math.floor(+(o&&o.s&&o.s[id])||0))}
  function list(o){var L=[];S.deck().forEach(function(k){var a=own(o,k.id),b=shy(o,k.id);if(b)L.push({id:k.id,s:true,n:b,t:a,k:k});if(a-b)L.push({id:k.id,s:false,n:a-b,t:a,k:k})});return L}
  function used(x){return mine.filter(function(y){return key(y)===key(x)}).length}
  function bd(){var d=el("div","tt-bd");for(var i=0;i<arguments.length;i++)if(arguments[i])d.appendChild(el("span",arguments[i][1],arguments[i][0]));return d}
  function dup(n){return n>1?["Doublon ×"+n,"d"]:["Unique",""]}
  /* envoie la mise après une courte pause, pour ne pas faire un appel par clic */
  function push(){D.lb.ok=D.lb.opok=false;clearTimeout(sent);sent=setTimeout(function(){sent=null;fly=true;lob("stake",mine.map(function(x){return{id:x.id,s:!!x.s}})).then(function(){fly=false;if(!sent)up()})},350);up()}
  function put(x){if(used(x)<x.n&&mine.length<10){mine.push({id:x.id,s:x.s});snd("put")}else{mine=mine.filter(function(y){return key(y)!==key(x)});snd("take")}push()}
  function grid(){b1.className=view==="me"?"on":"";b2.className=view==="op"?"on":"";b1.setAttribute("aria-pressed",view==="me");b2.setAttribute("aria-pressed",view==="op");pg.textContent="";
    info.textContent=view==="me"?"Clique sur une carte pour la miser, 10 au maximum. Reclique pour ajouter un doublon ou la retirer.":"Clique sur une carte pour la demander : "+D.op.n+" verra que tu la veux.";
    if(view==="op"&&!op){pg.appendChild(el("p",null,"Chargement…"));return}
    var L=list(view==="me"?me:op);if(view==="op"){var h={};L=L.filter(function(x){if(h[x.id])return false;return h[x.id]=1})}
    var ow=D.lb.ow;L.sort(function(x,y){var a=view==="me"?(ow.indexOf(y.id)>=0)-(ow.indexOf(x.id)>=0):0;return a||S.ror.indexOf(x.k.q)-S.ror.indexOf(y.k.q)||y.s-x.s||x.k.n.localeCompare(y.k.n)});
    L.forEach(function(x){var b=btn("","tt-pk",function(){if(view==="me")put(x);else{var i=want.indexOf(x.id);snd(i>=0?"take":"put");if(i>=0)want.splice(i,1);else if(want.length<10)want.push(x.id);marks();clearTimeout(st.w);st.w=setTimeout(function(){lob("want",want)},350)}});b._x=x;b.appendChild(S.card(x.k,{shiny:x.s}));b._b=el("div");b._q=el("span","q");b._q.hidden=true;add(b,b._q,b._b);pg.appendChild(b)});marks()}
  function marks(){Array.prototype.forEach.call(pg.children,function(b){var x=b._x;if(!x)return;var n=view==="me"?used(x):want.indexOf(x.id)>=0?1:0;b.classList.toggle("on",n>0);b.setAttribute("aria-pressed",n>0);b._q.hidden=!n;b._q.textContent=view==="me"?"×"+n:"Demandée";b._b.textContent="";var o=own(me,x.id);
      var d=view==="me"?bd(dup(x.t),D.lb.ow.indexOf(x.id)>=0?["Demandée","k"]:null):bd(dup(x.t),o?["Tu l'as",""]:["Il te manque","a"]);b._b.appendChild(d);b.setAttribute("aria-label",x.k.n+(x.s?", brillante":"")+", "+d.textContent)})}
  var last="";
  function up(){if(!sent&&!fly)mine=D.mst.slice();var a=D.lb.ok,o=D.lb.opok,s=JSON.stringify([mine,D.ost,a,o,D.lb.here,D.lb.ow,!!sent||fly,D.lb.v]);if(s===last)return;var pw=st.ow;last=s;
    A.className="tt-p"+(a?" rdy":"");B.className="tt-p"+(o?" rdy":"");A.textContent=B.textContent="";
    var h1=el("h3",null,"Ta mise"+(a?" ✅":"")),h2=el("h3",null,D.op.n+(o?" ✅":""));h1.appendChild(el("span",null,mine.length+" / 10"));h2.appendChild(el("span",null,D.ost.length+" / 10"));
    var l1=el("div","tt-sl"),l2=el("div","tt-sl");
    mine.forEach(function(x,i){var b=btn("","tt-pk",function(){snd("take");mine.splice(i,1);push()});b.title="Retirer";b.setAttribute("aria-label","Retirer "+((card(x.id)||{}).n||""));b.appendChild(mini(x));l1.appendChild(b)});
    D.ost.forEach(function(x){l2.appendChild(mini(x,bd(dup(op?own(op,x.id):1),own(me,x.id)?["Tu l'as",""]:["Manque","a"])))});
    if(!mine.length)l1.appendChild(el("p",null,"Choisis tes cartes ci-dessous"));if(!D.ost.length)l2.appendChild(el("p",null,"Rien pour l'instant"));
    add(A,h1,l1);add(B,h2,l2);
    var can=mine.length&&D.ost.length;ok.disabled=!can||!!sent||fly;ok.textContent=a?"Annuler ma validation":"Valider les mises";ok.className=a?"btn sec":"btn";
    lb.textContent=!mine.length?"Mise au moins une carte.":!D.ost.length?D.op.n+" n'a pas encore misé.":a?"En attente de "+D.op.n+"…":o?D.op.n+" a validé. À toi !":"Tu risques "+pl(mine.length,"carte")+" pour en gagner "+D.ost.length+".";
    var w2=JSON.stringify(D.lb.ow);if(w2!==pw){st.ow=w2;if(view==="me"&&pw!==undefined)grid();else marks()}else marks();
    lv.textContent="";lv.appendChild(leave())}
  add(tb,A,B);add(root,tb,seg,info,pg,bar,lv);add(w,root);st.up=up;grid();up();
  var g=gen,id=D.id;rpc("duel_cards",{p_id:id}).then(function(v){if(g!==gen||!st||st.id!==id)return;op=v||{c:{},s:{}};last="";if(view==="op")grid();up()}).catch(function(){})}

/* le nom du fichier du drapeau donnerait la réponse : on affiche une copie anonyme */
function flag(k){var i=document.createElement("img");i.className="tt-fl";i.alt="Drapeau à deviner";getFlag(k).then(function(u){i.src=u},function(){delete flags[k];i.src="/img/drapeaux/"+k+".webp"});return i}
function getFlag(k){return flags[k]=flags[k]||fetch("/img/drapeaux/"+k+".webp").then(function(r){return r.blob()}).then(function(b){return URL.createObjectURL(b)})}
/* 3 cœurs ; brk = le cœur qui vient d'être perdu se brise en deux */
function heart(on,brk,cls){var h=el("span","tt-h"+(brk?" brk":"")+(cls?" "+cls:""));h.appendChild(el("span","off",on?"❤️":"🖤"));if(brk){h.appendChild(el("i","l","❤️"));h.appendChild(el("i","r","❤️"))}return h}
function lives(f,brk){var d=el("span");for(var i=0;i<3;i++)d.appendChild(heart(i<3-f,brk&&i===3-f));return d}
var shown="",goed="",pv=null;
var CH={p:["✊","Pierre"],f:["✋","Feuille"],c:["✌️","Ciseaux"]},DIR={g:"à gauche",c:"au centre",d:"à droite"};
function face(m){if(m==null)return"💤";if(D.game==="chifoumi")return CH[m][0];return m}
function duo(a,b){var d=el("div","tt-duo"),x=el("div",null,face(a)),y=el("div",null,face(b));x.appendChild(el("small",null,"Toi"));y.appendChild(el("small",null,D.op.n));return add(d,x,y)}
/* résultat de la manche qui vient de finir */
function result(h){var q=el("div","tt-q"),t=h.pme>h.pop?"Manche gagnée !":h.pme<h.pop?"Manche perdue":"Égalité";
  if(h.q.o){var pt=!LIFE[D.game],ko=!pt&&h.me!==h.ans;if(ko&&shown!==D.id+":"+D.hist.length)q.appendChild(heart(false,true,"tt-hb"));t=(h.me==null?"Trop tard !":h.me===h.ans?"Bonne réponse !":"Raté !")+(pt?h.me===h.ans?" +"+h.pme:"":h.me===h.ans?"":" Tu perds une vie");
    if(h.q.f)q.appendChild(flag(h.q.f));else q.appendChild(el("div","tt-big",h.q.t));
    add(q,el("h3",null,t),el("p",null,"Réponse : "+h.q.o[+h.ans]+" · "+D.op.n+(h.op==null?" n'a pas répondu":h.op===h.ans?" a trouvé"+(pt?", +"+h.pop:""):" s'est trompé")));if(!pt&&(h.pme||h.pop)&&D.status==="play")q.appendChild(el("p",null,"On repart au niveau facile."))}
  else if(D.game==="penalty"){add(q,el("div","tt-duo",(h.pme?"⚽":"🧤")+" "+(h.pop?"⚽":"🧤")),el("h3",null,h.pme?"But pour toi !":h.me==null?"Tu n'as pas tiré":"Ton tir est arrêté"),
    el("p",null,(h.op!=null?D.op.n+(h.pop?" marque ":" tire ")+DIR[h.op.charAt(0)]+(h.pop?".":", tu l'arrêtes !"):D.op.n+" n'a pas tiré.")+(h.op!=null?" Il a plongé "+DIR[h.op.charAt(1)]+".":"")))}
  else if(D.game==="nombre")add(q,el("div","tt-big",h.ans),el("h3",null,t),el("p",null,"Toi : "+(h.me==null?"rien":h.me)+" · "+D.op.n+" : "+(h.op==null?"rien":h.op)));
  else add(q,duo(h.me,h.op),el("h3",null,t));
  return q}
function play(w){
  var rd=D.rd,p=el("div","tt-p tt-gz"),bar=el("div","tt-bar"),fi=el("i"),t0=rd.t0,h=D.hist[D.hist.length-1];bar.appendChild(fi);
  var live=!!rd.q&&now()>=t0-250;
  p.appendChild(bar);
  if(!live){if(h)p.appendChild(result(h));else{var c=el("div","tt-q"),n=el("div","tt-n",""),cn=0,x=GAMES[D.game],v=D.vote,ti=el("div","tt-big",x.i+" "+x.n),de=el("p",null,x.d),ks=PLAY,z=0;
      if(v)c.appendChild(el("p",null,(v.me?"Toi : "+GAMES[v.me].n:"Toi : pas de vote")+" · "+D.op.n+" : "+(v.op?GAMES[v.op].n:"pas de vote")+(v.rnd?" → tirage au sort !":"")));
      add(c,ti,de,n);p.appendChild(c)}
    fi.style.width="0";tick=setInterval(function(){var l=t0-now();if(n){var roll=v&&v.rnd&&l>4300;if(roll){if(++z%2)snd("roll");var y=GAMES[ks[z%ks.length]];ti.textContent=y.i+" "+y.n;de.textContent="\u00a0"}else{ti.textContent=x.i+" "+x.n;de.textContent=x.d}var k=l>0&&l<=3000&&!roll?4-Math.ceil(l/1000):0;if(k!==cn){cn=k;n.textContent=k||"\u00a0";if(k){n.classList.remove("p");void n.offsetWidth;n.classList.add("p");snd("count")}}}if(l<=-250&&rd.q){sig="";draw()}},100)}
  else{if(rd.r===1&&goed!==D.id){goed=D.id;var gw=Math.max(0,t0-now());setTimeout(function(){if(!p.isConnected&&!box.querySelector(".tt-q"))return;var go_=el("div","tt-go","GO !"),h_=box.querySelector(".tt-gz");if(!h_)return;h_.appendChild(go_);snd("go");setTimeout(function(){go_.remove()},800)},gw)}
    p.appendChild(ask(rd));var tk=function(){var k=Math.max(0,Math.min(1,(rd.dl-now())/rd.lim));fi.style.width=k*100+"%";bar.className="tt-bar"+(k<.25?" low":"")};tk();tick=setInterval(tk,100)}
  w.appendChild(p);
  var r=el("div","tt-row");r.style.justifyContent="space-between";var lv=rd.lv||1;if(D.game==="pays"){pre(0);pre(lv)}
  r.className="tt-row tt-ft";add(r,el("span",null,"Manche "+rd.r+(LIFE[D.game]?" · "+(D.sme>=3&&D.sop>=3?"Mort subite !":"Difficulté "+"★★★★★".slice(0,lv)+"☆☆☆☆☆".slice(lv)):"")),sndB(),btn(D.bot?"Arrêter":"Abandonner","btn sec",function(){var b=this;if(!D.bot&&b.dataset.ok!=="1"){b.dataset.ok="1";b.textContent=D.mode==="c"?"Confirmer : tu perds ta mise":"Confirmer l'abandon";return}act(function(){return rpc("duel_quit",{p_id:D.id}).then(enter)})}));w.appendChild(r)}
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

function done(w){
  var win=D.win===D.me,tk=D.taken||[],p=P(el("div","tt-big",D.win==null?"🤝":win?"🏆":"💥"),el("h3",null,D.win==null?"Égalité !":win?"Victoire !":"Défaite"));p.classList.add("tt-c");
  if(D.why&&/abandon/.test(D.why))p.appendChild(el("p",null,win?D.op.n+" a abandonné.":"Tu as abandonné."));else if(D.why&&/absent/.test(D.why))p.appendChild(el("p",null,win?D.op.n+" ne répondait plus.":"Tu n'as pas répondu pendant 3 manches."));
  if(tk.length){p.appendChild(el("p",null,(win?"Tu gagnes ":D.op.n+" remporte ta mise : ")+pl(tk.length,"carte")));var g=el("div","tt-won");tk.forEach(function(t){var c=card(t.id);if(c)g.appendChild(S.card(c,{shiny:t.s}))});p.appendChild(g)}
  else p.appendChild(el("p",null,D.win==null&&D.mode==="c"?"Chacun garde sa mise.":"Aucune carte en jeu."));
  if(D.mode==="c"&&!synced[D.id]){synced[D.id]=1;S.sync()}
  var r=el("div","tt-row"),d=D;add(r,btn("Revanche","btn",function(){if(d.bot&&GAMES[d.game].old)return goHome(1);act(function(){return S.sync().then(function(){return rpc("duel_open",d.bot?{p_bot:d.game}:{p_to:d.opid})}).then(function(v){if(v.err){msg=v.err;return goHome(1)}enter(v)})})}),btn("Retour","btn sec",function(){goHome(1)}));
  p.appendChild(r);w.appendChild(p)}

/* ---------- doublons : échange et fusion ---------- */
/* ---------- objectifs : quêtes du jour, roue de la chance, doublons ---------- */
var DP=1,WCOL={common:"#6b7280",uncommon:"#22c55e",rare:"#2563eb",vrare:"#a855f7",ultra:"#f472b6",legendary:"#f2b822",mythic:"#22d3ee"},WPK=["#3b82f6","#f59e0b","#ef4458","#14b8a6","#ec4899","#84cc16","#f97316","#8b5cf6"];
function objectifs(w){
  var qs=P(el("h3",null,"Quêtes du jour"),el("p",null,"Des quêtes chaque jour, des packs en récompense. Elles changent chaque jour à minuit.")),wh=P(el("h3",null,"Roue de la chance"),el("p",null,"1 tour gratuit par jour : des packs, ou une carte d'une certaine rareté."));
  add(w,qs,wh);
  var body=el("div","tt-qb");qs.appendChild(body);body.appendChild(el("p","tt-mu","Chargement…"));
  var drawQ=function(v){body.textContent="";(v.q||[]).forEach(function(x){var r=el("div","tt-qr"+(x.cl?" cl":""));var t=el("div","tt-qt");t.appendChild(el("b",null,x.t));var bar=el("div","tt-qbar"),f=el("i");f.style.width=Math.min(100,x.v/x.g*100)+"%";bar.appendChild(f);t.appendChild(bar);t.appendChild(el("small",null,x.v+" / "+x.g));r.appendChild(t);
      var b=btn(x.cl?"✓ Récupéré":x.v>=x.g?"+"+pl(x.r||1,"pack"):"En cours","btn"+(x.v>=x.g&&!x.cl?"":" sec"),function(){if(x.cl||x.v<x.g)return;b.disabled=true;act(function(){return rpc("deck_quest_claim",{p_id:x.id}).then(function(z){if(z.err)throw z;snd("win");return S.sync()}).then(function(){return rpc("deck_quests")}).then(function(z){x.cl=true;drawQ(z)})})});b.disabled=x.cl||x.v<x.g;r.appendChild(b);body.appendChild(r)})};
  rpc("deck_quests").then(function(v){if(v.err)throw v;COST=v.dbl||150;DP=v.dp||1;if(!(v.q||[]).length){body.textContent="";body.appendChild(el("p","tt-mu","Pas de quête aujourd'hui."))}else drawQ(v);if((v.wh||[]).length)wheel(wh,v.spins||0,v.wh);else wh.remove();objDoublons(w)}).catch(function(e){body.textContent="";if(e&&e.off)body.appendChild(el("p","tt-mu","Les objectifs arrivent bientôt."));else body.appendChild(say(err(e)))})}
var NS="http://www.w3.org/2000/svg";
function sv(t,a,p){var n=document.createElementNS(NS,t);for(var k in a)n.setAttribute(k,a[k]);if(p)p.appendChild(n);return n}
function shade(h,f){var n=parseInt(h.slice(1),16),r=n>>16,g=n>>8&255,b=n&255,t=f<0?0:255,p=Math.abs(f),m=function(v){return Math.round((t-v)*p+v)};return"rgb("+m(r)+","+m(g)+","+m(b)+")"}
function wheel(box,spins,WS){
  var n=WS.length,seg=360/n,C=150,RR=128,disc=el("div","tt-wd"),ov=el("div","tt-wo"),wr=el("div","tt-wh");
  var SV=sv("svg",{viewBox:"0 0 300 300"},disc),df=sv("defs",{},SV),pt=function(r,deg){var a=(deg-90)*Math.PI/180;return[(C+r*Math.cos(a)).toFixed(2),(C+r*Math.sin(a)).toFixed(2)]};
  WS.forEach(function(z,i){var col=z.k==="card"?(WCOL[z.q]||"#6b7280"):WPK[((z.n||1)-1)%WPK.length];
    var gr=sv("radialGradient",{id:"twg"+i,cx:C,cy:C,r:RR,gradientUnits:"userSpaceOnUse"},df);sv("stop",{offset:"0.15","stop-color":shade(col,-.45)},gr);sv("stop",{offset:"1","stop-color":shade(col,.12)},gr);
    var p0=pt(RR,i*seg),p1=pt(RR,(i+1)*seg);sv("path",{d:"M"+C+" "+C+"L"+p0[0]+" "+p0[1]+"A"+RR+" "+RR+" 0 "+(seg>180?1:0)+" 1 "+p1[0]+" "+p1[1]+"Z",fill:"url(#twg"+i+")",stroke:"rgba(8,12,28,.55)","stroke-width":"2"},SV);
    var mid=i*seg+seg/2,flip=mid>180,g=sv("g",{transform:"rotate("+mid+" "+C+" "+C+") translate("+C+" "+(C-84)+") rotate("+(flip?90:-90)+")"},SV),pack=z.k==="pack",
      l1=pack?"+"+(z.n||1):"CARTE",l2=pack?((z.n||1)>1?"PACKS":"PACK"):String(z.t||"").toUpperCase();
    var t1=sv("text",{x:0,y:pack?4:-4,"text-anchor":"middle","font-family":"system-ui,sans-serif","font-weight":"900","font-size":pack?(n>8?20:24):9,fill:"#fff","letter-spacing":pack?0:1.5,opacity:pack?1:.85},g);t1.textContent=l1;
    var t2=sv("text",{x:0,y:pack?17:10,"text-anchor":"middle","font-family":"system-ui,sans-serif","font-weight":"800","font-size":pack?9:(l2.length>9?10:12),fill:"#fff","letter-spacing":".8"},g);t2.textContent=l2;
    [t1,t2].forEach(function(t){t.style.paintOrder="stroke";t.setAttribute("stroke","rgba(0,0,0,.45)");t.setAttribute("stroke-width","2.5")})});
  var O=sv("svg",{viewBox:"0 0 300 300"},ov),od=sv("defs",{},O),gg=sv("linearGradient",{id:"twr",x1:0,y1:0,x2:1,y2:1},od);[["0","#fff1b0"],["0.5","#e9a82b"],["1","#8a5a12"]].forEach(function(s){sv("stop",{offset:s[0],"stop-color":s[1]},gg)});
  var hg=sv("radialGradient",{id:"twh",cx:"0.35",cy:"0.3",r:"0.8"},od);[["0","#fff1b0"],["1","#b9801c"]].forEach(function(s){sv("stop",{offset:s[0],"stop-color":s[1]},hg)});
  sv("circle",{cx:C,cy:C,r:139,fill:"none",stroke:"url(#twr)","stroke-width":22},O);sv("circle",{cx:C,cy:C,r:129,fill:"none",stroke:"rgba(0,0,0,.45)","stroke-width":2},O);
  for(var k=0;k<24;k++){var q=pt(139,k*15);sv("circle",{cx:q[0],cy:q[1],r:3.4,fill:k%2?"#ffe9a0":"#fff","opacity":k%2?.95:1},O)}
  sv("circle",{cx:C,cy:C,r:24,fill:"url(#twh)",stroke:"#7a4d0e","stroke-width":2},O);sv("circle",{cx:C,cy:C,r:15,fill:"#101a38",stroke:"#f6d02f","stroke-width":2},O);
  var st=sv("text",{x:C,y:C+6,"text-anchor":"middle","font-size":16,fill:"#f6d02f","font-family":"system-ui,sans-serif"},O);st.textContent="★";
  sv("path",{d:"M150 30L136 4Q150 -6 164 4Z",fill:"url(#twr)",stroke:"#6b440b","stroke-width":2,"stroke-linejoin":"round"},O);sv("circle",{cx:150,cy:11,r:3.5,fill:"#fff"},O);
  sv("ellipse",{cx:112,cy:78,rx:70,ry:34,fill:"rgba(255,255,255,.07)",transform:"rotate(-32 112 78)"},O);
  wr.appendChild(disc);wr.appendChild(ov);box.appendChild(wr);
  var res=el("p","tt-wr",spins<1?"Plus de tour pour aujourd'hui. Reviens demain !":""),rot=0;box.appendChild(res);
  var lab=function(){return spins>0?"Tourner la roue"+(spins>1?" ("+spins+" tours)":""):"Reviens demain"};
  var b=btn(lab(),"btn",function(){if(b.disabled)return;b.disabled=true;res.textContent="";act(function(){return rpc("deck_wheel").then(function(z){if(z.err)throw z;var ctr=z.i*seg+seg/2,want=((360-ctr)%360+360)%360;var prev=rot;rot=rot+360*6+((want-rot%360)+360)%360;var N=Math.min(120,Math.round((rot-prev)/seg));for(var q=1;q<=N;q++)(function(q){setTimeout(function(){snd("tick")},4600*(1-Math.pow(1-q/N,1/3)))})(q);disc.style.transition="transform 4.6s cubic-bezier(.12,.7,.1,1)";disc.style.transform="rotate("+rot+"deg)";snd("tap");
      return new Promise(function(ok){setTimeout(function(){ok(z)},4800)})}).then(function(z){var c=z.k==="card"?card(z.id):null;res.textContent=z.k==="pack"?"🎉 Tu gagnes "+pl(z.n,"pack")+" !":"🎉 Tu gagnes la carte "+(c?c.n:"")+" !";spins=z.left!=null?z.left:Math.max(0,spins-1);b.textContent=lab();b.disabled=spins<1;snd("win");return S.sync()})})});
  b.disabled=spins<1;box.appendChild(b)}
function objDoublons(w){
  var ds=S.ds(),pt=Math.floor(+ds.c._pt||0),n=0;S.deck().forEach(function(c){var k=Math.floor(+ds.c[c.id]||0)-Math.max(1,Math.floor(+ds.s[c.id]||0));if(k>0)n+=k});
  var a=n+pt,k=Math.floor(a/COST),bx=P(el("h3",null,COST+" doublons = "+pl(DP,"pack")),el("p",null,"Les doublons échangés sont choisis au hasard. Tu gardes toujours un exemplaire de chaque carte, et tes brillantes ne partent jamais."));
  var bar=el("div","tt-pts"),fi=el("i");fi.style.width=Math.min(100,a/COST*100)+"%";bar.appendChild(fi);bx.appendChild(el("small","tt-mu",fr(a)+" / "+COST+" doublons"));bx.appendChild(bar);
  var ms=el("p","tt-wr",""),b=btn(k>0?"Échanger : +"+pl(k*DP,"pack"):"Pas assez de doublons","btn",function(){if(b.disabled)return;b.disabled=true;act(function(){return S.sync().then(function(){return rpc("deck_trade_auto")}).then(function(z){if(z.err)throw z;snd("win");ms.textContent=z.packs>0?"✓ "+pl(z.packs,"pack")+" gagné"+(z.packs>1?"s":"")+".":"Pas assez de doublons.";return S.sync()}).then(function(){drawHome()})})});b.disabled=k<1;bx.appendChild(ms);bx.appendChild(b);w.appendChild(bx)}
function tradeAuto(w){
  var ds=S.ds(),pt=Math.floor(+ds.c._pt||0),bg=Math.floor(+ds.c._bg||0),n=0;
  S.deck().forEach(function(c){var k=Math.floor(+ds.c[c.id]||0)-Math.max(1,Math.floor(+ds.s[c.id]||0));if(k>0)n+=k});
  var a=n+pt,rest=a%COST,hd=P(el("h3",null,"Échange automatique"),el("p",null,"Dès que tu as "+COST+" doublons, ils sont échangés tout seuls contre 1 pack. Les doublons échangés sont choisis au hasard : tu n'as rien à faire."),el("p",null,"Tu gardes toujours au moins un exemplaire de chaque carte, et tes brillantes ne partent jamais."));
  var bar=el("div","tt-p tt-st"),pr=el("div","tt-pts"),fi=el("i");fi.style.width=Math.min(100,a/COST*100)+"%";pr.appendChild(fi);
  add(bar,el("div",null,pl(a>=COST?COST:a,"doublon")+" sur "+COST+" avant le prochain pack"+(a>=COST?" (échange en cours…)":"")),pr);
  add(w,hd,bar,P(el("h3",null,pl(bg,"pack")+" gagné"+(bg>1?"s":"")+" avec tes doublons")))}
function trade(w,fu){
  if(!fu){tradeAuto(w);return}
  var ds=S.ds(),pt=Math.floor(+ds.c._pt||0),L=S.deck().map(function(c){var n=Math.floor(+ds.c[c.id]||0),s=Math.floor(+ds.s[c.id]||0);return{c:c,n:n-Math.max(1,s)}}).filter(function(x){return x.n>0&&!(fu&&x.c.q==="mythic")});
  L.sort(function(a,b){return S.ror.indexOf(b.c.q)-S.ror.indexOf(a.c.q)||b.n-a.n});bag={};
  var hd=fu?P(el("h3",null,"5 doublons = 1 carte de la rareté au-dessus"),el("p",null,"Choisis 5 doublons de la même rareté : tu les perds et tu reçois une carte au hasard de la rareté supérieure.")):
    P(el("h3",null,COST+" doublons = 1 pack"),el("p",null,"Chaque doublon compte pour 1, quelle que soit sa rareté. Les doublons en trop sont gardés de côté pour la prochaine fois."),S.limit()?null:el("p",null,"En ce moment les packs sont illimités : ceux que tu gagnes ici serviront quand la limite sera active."));
  hd.appendChild(el("p",null,"Tu gardes toujours au moins un exemplaire de chaque carte, et tes brillantes ne partent jamais."));w.appendChild(hd);
  if(!L.length){w.appendChild(el("div","empty","Pas encore de doublon "+(fu?"à fusionner":"à échanger")+". Ouvre des decks pour en avoir."));return}
  var pg=el("div","tt-pg"),bar=el("div","tt-p tt-st"),lb=el("div"),pr=el("div","tt-pts"),fi=el("i"),row=el("div","tt-row"),ok=btn(fu?"Fusionner":"Échanger","btn",run);pr.appendChild(fi);
  var tot=function(){var n=0,p=0,q=null;L.forEach(function(x){var k=bag[x.c.id]||0;if(k){n+=k;p+=k;q=x.c.q}});return{n:n,p:p,q:q}};
  var up=function(){var t=tot();L.forEach(function(x){var k=bag[x.c.id]||0;x.t.textContent=k+" / "+x.n;x.m.disabled=!k;x.a.disabled=k>=x.n||(fu&&(t.n>=5||(t.q&&t.q!==x.c.q)))});
    if(fu){lb.textContent=t.n+" / 5"+(t.q?" · "+S.rar[t.q].l:"");fi.style.width=t.n*20+"%";ok.disabled=t.n!==5}
    else{var a=pt+t.p,k=Math.floor(a/COST);lb.textContent=pl(a,"doublon")+(pt?" (dont "+pt+" gardés)":"")+" → "+pl(k,"pack");fi.style.width=(k?100:a/COST*100)+"%";ok.disabled=k<1}};
  L.forEach(function(x){var d=el("div"),q=el("div","tt-qty");x.m=btn("−","nos",function(){snd("take");bag[x.c.id]--;up()});x.a=btn("+","nos",function(){snd("put");bag[x.c.id]=(bag[x.c.id]||0)+1;up()});x.m.setAttribute("aria-label","Retirer "+x.c.n);x.a.setAttribute("aria-label","Ajouter "+x.c.n);x.t=el("span");add(q,x.m,x.t,x.a);add(d,S.card(x.c,{count:x.n+1}),q);pg.appendChild(d)});
  row.style.marginTop="10px";add(row,ok);if(!fu)row.appendChild(btn("Tout sélectionner","btn sec",function(){L.forEach(function(x){bag[x.c.id]=x.n});up()}));row.appendChild(btn("Vider","btn sec",function(){bag={};up()}));
  add(w,pg,add(bar,lb,pr,row));up();
  function run(){var p={};Object.keys(bag).forEach(function(k){if(bag[k]>0)p[k]=bag[k]});act(function(){return S.sync().then(function(){return rpc(fu?"deck_fuse":"deck_trade",{p:p})}).then(function(v){if(v.err)throw v;return S.sync().then(function(){
      stop();if(!fu)snd("win");var w2=wrap();var c=fu&&card(v.id),q=P(el("h3",null,fu?"Fusion réussie !":v.packs>1?v.packs+" packs gagnés !":"1 pack gagné !"),fu?null:el("p",null,"Il te reste "+pl(v.pts,"doublon")+" de côté pour le prochain."));q.classList.add("tt-c");
      if(c){var g=el("div","tt-won");g.appendChild(S.card(c,{isNew:v.new}));q.appendChild(g);S.snd.start();S.snd.flip();S.snd.reveal(c.q)}
      var r=el("div","tt-row");add(r,btn(fu?"Fusionner encore":"Ouvrir mes packs","btn",function(){if(fu)goHome();else S.goH("#sniredecks")}),btn("Retour","btn sec",function(){goHome()}));q.appendChild(r);w2.appendChild(q)})})})}}

/* ---------- classements ---------- */
var bk="pts",BD=[["pts","✨ Points","point"],["packs","🎴 Decks ouverts","deck"],["cards","🃏 Cartes","carte différente"],["wins","⚔️ Duels gagnés","duel gagné"]];
function fr(n){return(+n||0).toLocaleString("fr-FR")}
function rk(n){return n+(n===1?"er":"e")}
function boards(){var g=gen;return rpc("deck_board").then(function(b){if(g!==gen||!on())return;if(b.err)throw b;board(b)})}
/* k = catégorie : la place devient un lien vers ce classement */
function tile(t,v,sub,x,k){var d=el("div","tt-tl"),b=el("strong",null,v);d.appendChild(el("span",null,t));if(x)b.appendChild(el("em",null," "+x));d.appendChild(b);var sm=el("small"),pm=/^(\d+(?:er|e))( sur [\d\s\u202f\u00a0]*\d)/.exec(sub);if(pm){var h=sm;if(k){h=btn("","tt-rl",function(){bk=k;S.goH("#sniredecks/classement")});h.setAttribute("aria-label",pm[0]+", voir le classement "+t);sm.appendChild(h)}h.appendChild(el("b",null,pm[1]));h.appendChild(document.createTextNode(pm[2]));sub=sub.slice(pm[0].length)}sm.appendChild(document.createTextNode(sub));d.appendChild(sm);return d}
/* les 4 grandes cases sont les boutons : un clic affiche le classement correspondant */
function board(b,foc){var w=wrap(),x=BD.filter(function(z){return z[0]===bk})[0],m=b.me||{},tl=el("div","tt-ts tt-bt");
  [["pts","Points",m.pts,m.rp],["packs","Decks ouverts",m.packs,m.rk],["cards","Cartes différentes",m.cards,m.rc],["wins","Duels gagnés",m.wins,m.rw]].forEach(function(z){var t=tile(z[1],fr(z[2]),z[3]?rk(z[3])+" sur "+fr(b.n):"Pas encore classé"),q=btn("","tt-tl"+(z[0]===bk?" on":""),function(){bk=z[0];board(b,true)});while(t.firstChild)q.appendChild(t.firstChild);q.setAttribute("aria-pressed",z[0]===bk);tl.appendChild(q);if(foc&&z[0]===bk)setTimeout(function(){q.focus({preventScroll:true})},0)});
  w.appendChild(tl);
  w.appendChild(el("h3","tt-bh","Classement · "+x[1]));
  var L=b[bk];if(!L.length)w.appendChild(el("div","empty",bk==="wins"?"Personne n'a encore gagné de duel compétitif. À toi d'ouvrir le bal !":"Pas encore de classement."));
  else{var ul=el("ul","tt-l tt-lb"),mp=function(k){var o={};(b[k]||[]).forEach(function(q){o[q.id]=q.v});return o},cm=mp("cards"),pk=mp("packs");L.forEach(function(p){var li=el("li","tt-lr"+(p.me?" me":"")),nb=btn("","tt-nm",function(){S.goH("#sniredecks/joueur/"+p.id)}),r=el("b","tt-rn"+(p.r<4?" r"+p.r:""),String(p.r)),fr2=el("div","tt-fr"),sub=bk==="packs"||bk==="pts"?(bk==="packs"?(cm[p.id]!=null?fr(cm[p.id])+" carte"+(cm[p.id]>1?"s":"")+" distincte"+(cm[p.id]>1?"s":""):""):(pk[p.id]!=null?fr(pk[p.id])+" deck"+(pk[p.id]>1?"s":"")+" ouvert"+(pk[p.id]>1?"s":""):"")):bk==="cards"?(pk[p.id]!=null?fr(pk[p.id])+" deck"+(pk[p.id]>1?"s":"")+" ouvert"+(pk[p.id]>1?"s":""):""):"",vb=el("div","tt-vb");fr2.appendChild(av(p));nb.appendChild(bt(p,el("span",null,p.n+(p.me?" (toi)":""))));if(sub)nb.appendChild(el("small",null,sub));vb.appendChild(el("strong",null,fr(p.v)));vb.appendChild(el("small",null,p.v>1?x[2].replace(/(\S+)/g,"$1s"):x[2]));add(li,r,fr2,nb,vb);ul.appendChild(li)});
    w.appendChild(P(ul,bk==="pts"?el("p","tt-nt","Points gagnés à chaque carte sortie d'un pack : Commune 1 · Peu commune 2 · Rare 4 · "+S.rar.vrare.l+" 8 · Ultra rare 20 · Légendaire 40 · Mythique 100. Une brillante compte double. Échanger ou perdre des cartes ne fait pas baisser tes points."):bk==="wins"?el("p","tt-nt","Seuls les duels compétitifs comptent."):null))}}

/* derniers duels, sur les profils */
function lastDuels(L){var h=el("ul","tt-l");L.forEach(function(x){var li=el("li"),d=el("div","g",(GAMES[x.game]||{n:"Duel"}).n+" contre "+x.op),k=(x.taken||[]).map(function(t){var c=card(t.id);return c?c.n:"Carte"}).join(", ");
  d.appendChild(el("small",null,x.sme+" – "+x.sop+(k?(x.r==="w"?" · Gagné : ":" · Perdu : ")+k:x.stake?"":" · Pour le fun")));add(li,el("span",x.r==="w"?"w":x.r==="l"?"l":"",x.r==="w"?"Victoire":x.r==="l"?"Défaite":"Égalité"),d);h.appendChild(li)});
  return P(el("h3",null,"⚔️ Derniers duels"),h)}

/* ---------- profil d'un joueur ---------- */
function prof(id){var g=gen;return rpc("deck_profile",{p_uid:id}).then(function(p){
  /* SQL d'avant la version 8 : seul mon propre historique est disponible */
  return !p.err&&!p.hist&&S.me().user.id===p.id?rpc("duel_home").then(function(h){p.hist=h.hist;return p},function(){return p}):p}).then(function(p){if(g!==gen||!on())return;if(p.err){add(wrap(),btn("← Classements","tt-back",function(){S.goH("#sniredecks/classement")}),el("div","empty",p.err));return}
  var w=wrap(),h=el("div","tt-pf"),me=S.me().user.id===p.id,t=p.st,own=0,all=0;h.appendChild(av(p));h.appendChild(bt(p,el("h3",null,p.n+(me?" (toi)":""))));add(w,btn("← Classements","tt-back",function(){S.goH("#sniredecks/classement")}),h);
  var tl=el("div","tt-ts p5");tl.appendChild(tile("Points",fr(t.pts),rk(t.rp)+" sur "+fr(p.n_all),"","pts"));tl.appendChild(tile("Packs ouverts",fr(t.packs),rk(t.rk)+" sur "+fr(p.n_all),"","packs"));tl.appendChild(tile("Cartes différentes",fr(t.cards),rk(t.rc)+" sur "+fr(p.n_all),"","cards"));tl.appendChild(tile("Chance",t.packs?(t.pts/t.packs).toFixed(1).replace(".",","):"0","points gagnés par pack","pts / pack"));tl.appendChild(tile("Duels gagnés",fr(t.wins),rk(t.rw)+" sur "+fr(p.n_all)+" · "+pl(p.lost,"défaite"),"","wins"));w.appendChild(tl);
  var ch=el("div","tt-ch");S.ror.slice().reverse().forEach(function(q){var b=p.by&&p.by[q];if(!b)return;own+=b[0];all+=b[1];var c=el("span","r-"+q);c.appendChild(el("i"));c.appendChild(document.createTextNode(S.rar[q].l+" "+b[0]+"/"+b[1]+(b[0]===b[1]?" ✓":"")));ch.appendChild(c)});
  var pc=all?Math.round(own/all*100):0,br=el("div","tt-pts"),fi=el("i"),hd=el("h3",null,"Collection");fi.style.width=pc+"%";br.appendChild(fi);hd.appendChild(el("span",null,own+" sur "+all+" · "+pc+" %"));hd.className="tt-sp";w.appendChild(P(hd,br,ch,S.extra({sr:p.x&&p.x.sr,rb:p.x&&p.x.rb,gp:p.x&&p.x.gp,sh:p.shiny})));
  var vh=el("div","tt-vh"),v=P(vh);vh.appendChild(el("h3",null,"⭐ Vitrine"));if(me)vh.appendChild(btn(p.vit.length?"Modifier":"Créer ma vitrine","btn sec tt-sm",function(){S.goH("#sniredecks/collection")}));
  if(p.vit.length){/* meuble vitré : lampes en haut, podium à l'intérieur, vitre et reflets par-dessus, socle en bas */
    var cs=el("div","tt-case"),gl=el("div","gl"),lp=el("div","lp");for(var z=0;z<3;z++)lp.appendChild(el("i"));gl.appendChild(el("i"));add(cs,lp,podium(p.vit),gl);v.appendChild(cs)}else v.appendChild(el("p",null,me?"Tu n'as pas encore choisi tes 3 cartes préférées.":p.n+" n'a pas encore de vitrine."));w.appendChild(v);
  if(p.hist&&p.hist.length)w.appendChild(lastDuels(p.hist))})}
/* légendaires et mythiques : la carte s'oriente vers la souris, avec un léger reflet qui la suit */
function tilt(k,q){if(q!=="legendary"&&q!=="mythic")return k;var w=el("div","tt-tilt"),f=el("div","tt-glr"),calm=window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)");w.appendChild(k);k.appendChild(f);
  w.onpointermove=function(e){if(e.pointerType!=="mouse"||calm&&calm.matches)return;var b=w.getBoundingClientRect(),x=Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y=Math.max(0,Math.min(1,(e.clientY-b.top)/b.height));w.classList.add("on");
    k.style.transform="perspective(750px) rotateX("+((.5-y)*22).toFixed(2)+"deg) rotateY("+((x-.5)*26).toFixed(2)+"deg) scale(1.04)";f.style.background="radial-gradient(circle at "+(x*100).toFixed(1)+"% "+(y*100).toFixed(1)+"%,rgba(255,255,255,.3),rgba(255,255,255,0) 55%)"};
  w.onpointerleave=function(){w.classList.remove("on");k.style.transform=""};return w}
/* podium : top 1 au centre, top 2 à gauche, top 3 à droite */
function podium(v){var g=el("div","tt-pod");v.forEach(function(x){var c=card(x.id);if(!c)return;var n=g.childNodes.length+1,d=el("div","p"+n),m=el("div","st");d.appendChild(tilt(S.card(c,{shiny:x.s}),c.q));m.appendChild(el("b",null,String(n)));m.setAttribute("aria-label","Top "+n);d.appendChild(m);g.appendChild(d)});return g}
function show3(v){var g=el("div","tt-won");v.forEach(function(x){var c=card(x.id);if(c)g.appendChild(S.card(c,{shiny:x.s}))});return g}

/* ---------- vitrines des autres joueurs (la sienne se modifie en haut de la collection) ---------- */
function vit(){var g=gen;return rpc("deck_showcases").then(function(d){if(g!==gen||!on())return;if(d.err)throw d;
  var w=wrap();w.appendChild(btn("← Ma collection","tt-back",function(){S.goH("#sniredecks/collection")}));if(!d.all.length){w.appendChild(el("div","empty","Personne d'autre n'a encore de vitrine."));return}
  var gr=el("div","tt-vg");d.all.forEach(function(p){var b=btn("","tt-vc",function(){S.goH("#sniredecks/joueur/"+p.id)}),h=el("div","tt-pf");h.appendChild(av(p));h.appendChild(bt(p,el("b",null,p.n)));b.appendChild(h);b.appendChild(show3(p.v));gr.appendChild(b)});w.appendChild(gr)})}

window.SNIRTEST={show:function(){if(D&&/^(play|wait|lobby)$/.test(D.status)&&S.route()[1]==="duel"&&S.me().state==="in"){sig="";stop();draw();loop();return}D=null;show()}};
})();
