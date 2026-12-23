/* Couche de compatibilité : fait tourner le site hors de claude.ai avec Supabase.
   Fournit window.claude.use("db" | "user" | "assets" | "downloads" | "sample"). */
(function(){
"use strict";
var CFG={
  url:"https://tzcvpazhrudjwesurmfk.supabase.co",
  key:"sb_publishable_VYeislJelHRxyU0yEbLoYg_wkum4ONJ",
  bucket:"assets",
  sdk:"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"
};
var clientP=null,authP=null,cache={};

function loadClient(){
  if(clientP)return clientP;
  clientP=new Promise(function(res,rej){
    var s=document.createElement("script");s.src=CFG.sdk;
    s.onload=function(){res(window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,detectSessionInUrl:true,autoRefreshToken:true}}))};
    s.onerror=function(){rej(new Error("sdk"))};
    document.head.appendChild(s);
  });
  window.__sbP=clientP;
  return clientP;
}

/* ---------- Écran de connexion ---------- */
function showLogin(client){
  return new Promise(function(done){
    var ov=document.createElement("div");
    ov.style.cssText="position:fixed;inset:0;z-index:99999;background:#0e1016;color:#e8eaf0;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,Segoe UI,sans-serif";
    ov.innerHTML='<div style="width:100%;max-width:380px;background:#171a23;border:1px solid #2a2f3d;border-radius:14px;padding:26px;text-align:center">'+
      '<div style="font-size:22px;font-weight:700;margin-bottom:6px">SniR Esport</div>'+
      '<div style="color:#9aa3b5;font-size:14px;margin-bottom:20px">Connecte-toi pour accéder au site de l’association.</div>'+
      '<button id="sl-d" style="width:100%;padding:12px;border:0;border-radius:9px;background:#5865f2;color:#fff;font-size:15px;font-weight:600;cursor:pointer">Continuer avec Discord</button>'+
      '<div style="margin:18px 0 12px;color:#6b7386;font-size:12px">ou avec un code reçu par email</div>'+
      '<div id="sl-1"><div id="sl-t" style="margin:0 0 10px;display:flex;justify-content:center"></div><input id="sl-m" type="email" placeholder="ton@email.fr" autocomplete="email" style="width:100%;box-sizing:border-box;padding:11px;border-radius:9px;border:1px solid #2a2f3d;background:#0e1016;color:#e8eaf0;font-size:15px;margin-bottom:10px">'+
      '<button id="sl-s" style="width:100%;padding:11px;border:1px solid #2a2f3d;border-radius:9px;background:transparent;color:#e8eaf0;font-size:15px;cursor:pointer">Recevoir le code</button></div>'+
      '<div id="sl-2" style="display:none"><input id="sl-c" inputmode="numeric" autocomplete="one-time-code" placeholder="Code reçu" style="width:100%;box-sizing:border-box;padding:11px;border-radius:9px;border:1px solid #2a2f3d;background:#0e1016;color:#e8eaf0;font-size:18px;letter-spacing:4px;text-align:center;margin-bottom:10px">'+
      '<button id="sl-v" style="width:100%;padding:11px;border:0;border-radius:9px;background:#3b82f6;color:#fff;font-size:15px;font-weight:600;cursor:pointer">Valider</button></div>'+
      '<div id="sl-e" style="color:#f87171;font-size:13px;margin-top:12px;min-height:16px"></div></div>';
    document.body.appendChild(ov);
    var $=function(i){return ov.querySelector("#"+i)},err=function(t){$("sl-e").textContent=t||""},email="";
    $("sl-d").onclick=function(){err("");try{localStorage.setItem("snirNext",location.pathname)}catch(e){}client.auth.signInWithOAuth({provider:"discord",options:{redirectTo:location.origin+"/prive/"}}).then(function(r){if(r.error)err("Connexion Discord impossible.")})};
    var tsId=null,tsTok="",tsN=0;
    (function tsGo(){if(window.turnstile){try{tsId=turnstile.render($("sl-t"),{sitekey:"0x4AAAAAAG56Tdga_xVI3pr8",language:"fr",theme:"dark",callback:function(t){tsTok=t},"expired-callback":function(){tsTok=""},"error-callback":function(){tsTok=""}})}catch(e){}return}
      if(++tsN>50)return;if(tsN===1&&!document.querySelector('script[src*="turnstile/v0/api.js"]')){var sc=document.createElement("script");sc.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";sc.async=true;document.head.appendChild(sc)}setTimeout(tsGo,200)})();
    $("sl-s").onclick=function(){
      email=$("sl-m").value.trim();if(!email){err("Entre ton email.");return}
      if(!tsTok){err("Attends la vérification anti-robot (quelques secondes), puis réessaie.");return}
      err("");$("sl-s").disabled=true;
      client.auth.signInWithOtp({email:email,options:{shouldCreateUser:true,captchaToken:tsTok}}).then(function(r){
        $("sl-s").disabled=false;tsTok="";try{if(tsId!==null)turnstile.reset(tsId)}catch(e){}
        if(r.error){err(/rate|limit/i.test(r.error.message)?"Trop de demandes, réessaie dans quelques minutes.":"Envoi impossible : "+r.error.message);return}
        $("sl-1").style.display="none";$("sl-2").style.display="";$("sl-c").focus();
      });
    };
    $("sl-v").onclick=function(){
      var c=$("sl-c").value.replace(/\s/g,"");if(!c){err("Entre le code.");return}
      err("");client.auth.verifyOtp({email:email,token:c,type:"email"}).then(function(r){
        if(r.error){err("Code incorrect ou expiré.");return}
        ov.remove();done(r.data.session);
      });
    };
    client.auth.onAuthStateChange(function(ev,s){if(ev==="SIGNED_IN"&&s&&ov.parentNode){ov.remove();done(s)}});
  });
}

/* ---------- Double authentification : code à 6 chiffres demandé si le compte l'a activée ---------- */
function blockMfa(){
  return new Promise(function(){
    var ov=document.createElement("div");
    ov.style.cssText="position:fixed;inset:0;z-index:99999;background:#0e1016;color:#e8eaf0;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,Segoe UI,sans-serif";
    ov.innerHTML='<div style="width:100%;max-width:400px;background:#171a23;border:1px solid #2a2f3d;border-radius:14px;padding:26px;text-align:center">'+
      '<div style="font-size:21px;font-weight:700;margin-bottom:8px">Double authentification obligatoire</div>'+
      '<div style="color:#9aa3b5;font-size:14px;line-height:1.5;margin-bottom:18px">Pour ton rôle (Président / Vice-Président), active d’abord la double authentification sur le site : Compte, puis Paramètres du compte. Reviens ensuite ici.</div>'+
      '<a href="/#profil" style="display:block;padding:11px;border-radius:9px;background:#3b82f6;color:#fff;font-size:15px;font-weight:600;text-decoration:none">Ouvrir mon compte</a></div>';
    document.body.appendChild(ov)})
}
function gateMfa(client,session){
  return client.auth.mfa.getAuthenticatorAssuranceLevel().then(function(r){
    var a=r&&r.data;
    if(!a||a.nextLevel!=="aal2"||a.currentLevel==="aal2")return client.rpc("mfa_required").then(function(x){return x&&x.data===true?blockMfa():session},function(){return session});
    return client.auth.mfa.listFactors().then(function(f){
      var ts=((f.data&&f.data.totp)||[]).filter(function(x){return x.status==="verified"});if(!ts.length)return session;
      return new Promise(function(done){
        var ov=document.createElement("div");
        ov.style.cssText="position:fixed;inset:0;z-index:99999;background:#0e1016;color:#e8eaf0;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,Segoe UI,sans-serif";
        ov.innerHTML='<div style="width:100%;max-width:380px;background:#171a23;border:1px solid #2a2f3d;border-radius:14px;padding:26px;text-align:center">'+
          '<div style="font-size:22px;font-weight:700;margin-bottom:6px">Vérification en 2 étapes</div>'+
          '<div style="color:#9aa3b5;font-size:14px;margin-bottom:18px">Entre le code à 6 chiffres de ton application d’authentification.</div>'+
          '<input id="mf-c" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456" style="width:100%;box-sizing:border-box;padding:11px;border-radius:9px;border:1px solid #2a2f3d;background:#0e1016;color:#e8eaf0;font-size:20px;letter-spacing:5px;text-align:center;margin-bottom:10px">'+
          '<button id="mf-v" style="width:100%;padding:11px;border:0;border-radius:9px;background:#3b82f6;color:#fff;font-size:15px;font-weight:600;cursor:pointer">Valider</button>'+
          '<div id="mf-e" style="color:#f87171;font-size:13px;margin-top:12px;min-height:16px"></div>'+
          '<button id="mf-o" style="background:none;border:0;color:#9aa3b5;font-size:13px;cursor:pointer;text-decoration:underline">Se déconnecter</button></div>';
        document.body.appendChild(ov);
        var q=function(i){return ov.querySelector("#"+i)},err=function(x){q("mf-e").textContent=x||""};
        var go=function(){var c=q("mf-c").value.replace(/\D/g,"");if(c.length!==6){err("Entre les 6 chiffres du code.");return}
          err("");q("mf-v").disabled=true;
          (function(){var i=0,last=null;return (function nx(){if(i>=ts.length)return Promise.resolve(last);return client.auth.mfa.challengeAndVerify({factorId:ts[i++].id,code:c}).then(function(r){if(!r.error)return r;last=r;return nx()})})()})().then(function(x){q("mf-v").disabled=false;
            if(x.error){err("Code incorrect ou expiré.");return}
            client.auth.getSession().then(function(g){ov.remove();done((g.data&&g.data.session)||session)})})};
        q("mf-v").onclick=go;q("mf-c").onkeydown=function(e){if(e.key==="Enter")go()};
        q("mf-o").onclick=function(){client.auth.signOut().then(function(){location.reload()})};
        setTimeout(function(){try{q("mf-c").focus()}catch(e){}},50);
      });
    });
  }).catch(function(){return session});
}

function auth(){
  if(authP)return authP;
  authP=loadClient().then(function(client){
    return client.auth.getSession().then(function(r){
      var fin=function(s){return gateMfa(client,s).then(function(s2){return {client:client,session:s2}})};
      if(r.data&&r.data.session)return fin(r.data.session);
      return showLogin(client).then(fin);
    });
  });
  return authP;
}

/* ---------- db ---------- */
function mkDb(client){
  function split(p){var i=p.indexOf("/");return [p.slice(0,i),p.slice(i+1)]}
  function snapOf(id,row){return {id:id,exists:!!row,data:function(){return row?row:undefined}}}
  function listen(c,fn){
    var ch=client.channel("docs-"+c+"-"+Math.random().toString(36).slice(2));
    ch.on("postgres_changes",{event:"*",schema:"public",table:"docs",filter:"collection=eq."+c},fn).subscribe();
    return function(){try{client.removeChannel(ch)}catch(e){}};
  }
  function docRef(path){
    var a=split(path),c=a[0],id=a[1];
    return {
      id:id,
      get:function(){return client.from("docs").select("data").eq("collection",c).eq("id",id).maybeSingle().then(function(r){if(r.error)throw r.error;return snapOf(id,r.data&&r.data.data)})},
      set:function(d){return client.from("docs").upsert({collection:c,id:id,data:d,updated_at:new Date().toISOString()}).then(function(r){if(r.error)throw r.error})},
      update:function(p){return client.rpc("doc_merge",{p_collection:c,p_id:id,p_patch:p}).then(function(r){if(r.error)throw r.error})},
      delete:function(){return client.from("docs").delete().eq("collection",c).eq("id",id).then(function(r){if(r.error)throw r.error})},
      onSnapshot:function(ok,bad){
        var cur=null,stop=function(){};
        client.from("docs").select("data").eq("collection",c).eq("id",id).maybeSingle().then(function(r){
          if(r.error){bad&&bad(r.error);return}
          cur=r.data&&r.data.data;ok(snapOf(id,cur));
          stop=listen(c,function(p){
            var row=p.eventType==="DELETE"?p.old:p.new;if(!row||row.id!==id)return;
            cur=p.eventType==="DELETE"?null:row.data;ok(snapOf(id,cur));
          });
        });
        return function(){stop()};
      }
    };
  }
  function collRef(c){
    return {
      add:function(d){
        var id="";try{var u=new Uint8Array(10);crypto.getRandomValues(u);id=Array.prototype.map.call(u,function(b){return("0"+b.toString(16)).slice(-2)}).join("")}catch(e){id=String(Date.now())+Math.floor(Math.random()*1e6)}
        return client.from("docs").insert({collection:c,id:id,data:d,updated_at:new Date().toISOString()}).then(function(r){if(r.error)throw r.error;return docRef(c+"/"+id)})
      },
      onSnapshot:function(ok,bad){
        var m=new Map(),stop=function(){},dead=false;
        var emit=function(){ok({docs:Array.from(m.entries()).map(function(e){return {id:e[0],data:function(){return e[1]}}})})};
        client.from("docs").select("id,data").eq("collection",c).limit(10000).then(function(r){
          if(dead)return;
          if(r.error){bad&&bad(r.error);return}
          r.data.forEach(function(x){m.set(x.id,x.data)});emit();
          stop=listen(c,function(p){
            if(p.eventType==="DELETE"){if(p.old&&p.old.id!=null)m.delete(p.old.id)}
            else if(p.new)m.set(p.new.id,p.new.data);
            emit();
          });
        });
        return function(){dead=true;stop()};
      }
    };
  }
  return {doc:docRef,collection:collRef};
}

/* ---------- user ---------- */
function mkUser(client,session){
  return {
    id:function(){return Promise.resolve(session.user.id)},
    avatar:function(){var m=(session.user&&session.user.user_metadata)||{};return Promise.resolve(m.avatar_url||m.picture||"")},
    info:function(){var u=session.user||{},m=u.user_metadata||{};return Promise.resolve({email:u.email||"",name:m.pseudo||(m.custom_claims&&m.custom_claims.global_name)||m.full_name||m.name||(u.email||"").split("@")[0],discord:m.full_name||m.name||"",avatar:m.avatar_url||m.picture||""})},
    isOwner:function(){return client.rpc("is_admin").then(function(r){return r.data===true})},
    signOut:function(){return client.auth.signOut().then(function(){location.reload()})}
  };
}

/* ---------- assets ---------- */
function hex32(){var a=new Uint8Array(16);crypto.getRandomValues(a);return Array.from(a).map(function(b){return ("0"+b.toString(16)).slice(-2)}).join("")}
function mkAssets(client){
  return {
    upload:function(blob){
      var id=hex32(),type=blob.type||"application/octet-stream";
      return client.storage.from(CFG.bucket).upload(id,blob,{contentType:type,upsert:false}).then(function(r){
        if(r.error)throw r.error;
        return {id:id,url:"/_blob/"+id,sizeBytes:blob.size,contentType:type};
      });
    },
    delete:function(id){return client.storage.from(CFG.bucket).remove([id]).then(function(r){if(r.error)throw r.error})},
    list:function(){return Promise.resolve({assets:[],usage:{}})}
  };
}

/* ---------- downloads ---------- */
var downloads={
  save:function(o){
    var d=o.data,b=(d instanceof Blob)?d:new Blob([d]);
    var u=URL.createObjectURL(b),a=document.createElement("a");
    a.href=u;a.download=o.filename||"fichier";document.body.appendChild(a);a.click();
    setTimeout(function(){a.remove();URL.revokeObjectURL(u)},1000);
    return Promise.resolve();
  }
};

window.claude={
  use:function(name){
    if(cache[name])return cache[name];
    var p;
    if(name==="downloads")p=Promise.resolve(downloads);
    else if(name==="db"||name==="user"||name==="assets"){
      p=auth().then(function(a){
        if(name==="db")return mkDb(a.client);
        if(name==="user")return mkUser(a.client,a.session);
        return mkAssets(a.client);
      }).catch(function(){return null});
    }else p=Promise.resolve(null); /* sample (import IA) non disponible hors claude.ai */
    cache[name]=p;return p;
  }
};
})();
