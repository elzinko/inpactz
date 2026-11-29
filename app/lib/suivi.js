/* Mesure d'audience et suivi des erreurs (PostHog, serveurs dans l'Union européenne).
   Rien n'est chargé ni envoyé sans l'accord de la personne (bandeau, choix gardé 6 mois).
   Données minimisées : aucun texte de la page, aucun champ saisi, aucune adresse e-mail,
   pas d'enregistrement de session ; l'adresse des pages est envoyée sans paramètres ni ancre
   (les liens de connexion y portent des jetons). */
const Suivi=(()=>{
 const K="tp-consentement",DUREE=182*864e5,MAX_FILE=50;
 const conf=()=>(typeof CONFIG!=="undefined"&&CONFIG.posthog)||{};
 const actif=()=>!!conf().cle;
 const espace=()=>/^\/admin\//.test(location.pathname)?"bureau":/^\/chauffeur\//.test(location.pathname)?"chauffeur":"site";
 function lire(){try{const v=JSON.parse(localStorage.getItem(K)||"null");return v&&Date.now()-v.t<DUREE?v.ok:null}catch(e){return null}}
 function ecrire(ok){try{localStorage.setItem(K,JSON.stringify({ok,t:Date.now()}))}catch(e){}}
 const propre=u=>{try{const x=new URL(u,location.href);x.search="";x.hash="";return x.toString()}catch(e){return""}};
 let pret=null,file=[],ident=null;

 function charger(){
  if(pret)return pret;
  pret=new Promise((ok,ko)=>{const s=document.createElement("script");s.src="/vendor/posthog/posthog.js";s.async=true;
   s.onerror=()=>{pret=null;ko(new Error("suivi indisponible"))};
   s.onload=()=>{const c=conf();
    posthog.init(c.cle,{
     api_host:c.hote||"https://eu.i.posthog.com",ui_host:"https://eu.posthog.com",
     person_profiles:"identified_only",
     capture_pageview:true,capture_pageleave:true,
     autocapture:{dom_event_allowlist:["click","submit"]},
     mask_all_text:true,mask_all_element_attributes:true,
     disable_session_recording:true,disable_surveys:true,
     capture_exceptions:true,
     respect_dnt:true,
     persistence:"localStorage+cookie",secure_cookie:location.protocol==="https:",
     before_send(ev){if(!ev)return ev;const p=ev.properties||{};
      for(const k of ["$current_url","$referrer","$initial_referrer","$initial_current_url"])if(p[k]&&p[k]!=="$direct")p[k]=propre(p[k]);
      for(const k of ["$pathname","$initial_pathname"])if(typeof p[k]==="string")p[k]=p[k].split("?")[0];
      delete p.$search_engine;return ev},
     loaded(ph){ph.register({app:"tournee-pav",espace:espace()});if(ident)appliquerIdent(ph);
      file.splice(0).forEach(([n,pr])=>ph.capture(n,pr));ok(ph)}
    })};
   document.head.appendChild(s)});
  return pret}
 function appliquerIdent(ph){const {utilisateur,entreprise,offre}=ident;
  if(utilisateur)ph.identify(utilisateur);ph.register({entreprise_id:entreprise||null,offre:offre||null})}

 function effacerTraces(){try{Object.keys(localStorage).filter(k=>/^ph_|__ph_/.test(k)).forEach(k=>localStorage.removeItem(k))}catch(e){}
  document.cookie.split(";").map(c=>c.split("=")[0].trim()).filter(n=>/^ph_/.test(n)).forEach(n=>{document.cookie=n+"=; Max-Age=0; path=/"})}

 function choisir(ok){ecrire(ok);fermerBandeau();
  if(ok){charger().then(ph=>{ph.opt_in_capturing()}).catch(()=>{})}
  else{if(window.posthog&&posthog.__loaded){posthog.opt_out_capturing();posthog.reset()}file=[];effacerTraces()}}

 function fermerBandeau(){const b=document.getElementById("tp-cookies");if(b)b.remove()}
 function bandeau(){
  if(!actif()||document.getElementById("tp-cookies"))return;
  if(!document.getElementById("tp-cookies-css")){const st=document.createElement("style");st.id="tp-cookies-css";
   st.textContent=`#tp-cookies{position:fixed;z-index:3000;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));max-width:560px;margin:0 auto;background:var(--surface,#fff);color:var(--ink,#111);border:1px solid var(--line,#ddd);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:14px 16px;display:flex;flex-direction:column;gap:10px;font-size:.9rem;line-height:1.4}
#tp-cookies p{margin:0}#tp-cookies a{color:inherit}#tp-cookies .r{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}#tp-cookies button{min-height:40px;padding:0 16px}`;
   document.head.appendChild(st)}
  const b=document.createElement("div");b.id="tp-cookies";b.setAttribute("role","dialog");b.setAttribute("aria-label","Cookies de mesure d'audience");
  b.innerHTML=`<p>Nous aimerions mesurer l'utilisation du service et repérer les erreurs, avec un cookie de mesure (PostHog, hébergé dans l'UE). Aucun contenu de vos fiches n'est transmis. Vous pouvez changer d'avis à tout moment. <a href="/confidentialite.html#cookies">En savoir plus</a></p>
<div class="r"><button class="btn" type="button" data-suivi="non">Refuser</button><button class="btn pri" type="button" data-suivi="oui">Accepter</button></div>`;
  b.addEventListener("click",e=>{const x=e.target.closest("[data-suivi]");if(x)choisir(x.dataset.suivi==="oui")});
  (document.body||document.documentElement).appendChild(b)}

 function demarrer(){if(!actif())return;const c=lire();if(c===true)charger().catch(()=>{});else if(c===null)bandeau()}
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",demarrer);else demarrer();
 // Lien « Gérer les cookies » (pied de page, compte) : data-act="cookies" ou href="#cookies-choix".
 document.addEventListener("click",e=>{const a=e.target.closest('[data-cookies],a[href="#cookies-choix"]');if(a){e.preventDefault();fermerBandeau();bandeau()}});

 return{
  actif,consentement:lire,choisir,ouvrir:()=>{fermerBandeau();bandeau()},
  /** Événement métier. Sans consentement : rien n'est envoyé. */
  evenement(nom,props){if(!actif()||lire()!==true)return;
   if(window.posthog&&posthog.__loaded)posthog.capture(nom,props||{});else if(file.length<MAX_FILE)file.push([nom,props||{}])},
  /** Rattache les événements à un identifiant technique (jamais l'e-mail). */
  identifier(utilisateur,entreprise,offre){ident={utilisateur,entreprise,offre};if(window.posthog&&posthog.__loaded&&lire()===true)appliquerIdent(posthog)},
  oublier(){ident=null;if(window.posthog&&posthog.__loaded)posthog.reset()}
 };
})();
