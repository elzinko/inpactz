/* Appli chauffeur : connexion par code entreprise + nom + code, uniquement ses tournées.
   Les données passent par les fonctions chauffeur_* de la base (jamais les fiches complètes). */
const LS={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
const sb=CONFIG.supabaseUrl&&typeof supabase!=="undefined"?supabase.createClient(CONFIG.supabaseUrl,CONFIG.supabaseCle,{auth:{persistSession:false}}):null;
const S={me:null,jeton:LS.get("ch-jeton"),ent:LS.get("ch-entreprise")||"",noms:null,pick:LS.get("ch-nom")||"",tour:null,mode:"un",entNom:"",charge:false};
const CT=()=>T(S.tour);
/* Écran allumé pendant une tournée ouverte (le téléphone sert de GPS et de liste). */
let verrou=null,verrouDemande=false,verrouVoulu=false;
async function verrouEcran(on){verrouVoulu=on;try{
 if(on&&!verrou&&!verrouDemande&&"wakeLock" in navigator&&document.visibilityState==="visible"){verrouDemande=true;
  try{const v=await navigator.wakeLock.request("screen");v.addEventListener("release",()=>{if(verrou===v)verrou=null});verrou=v}finally{verrouDemande=false}
  if(!verrouVoulu)verrouEcran(false)}
 else if(!on&&verrou){const v=verrou;verrou=null;await v.release()}}catch(e){}}
function render(){
 $("#sub").textContent=S.me?`${S.entNom?S.entNom+" · ":""}${CHn(S.me)}`:"Appli chauffeur";
 $("#topR").innerHTML=S.me?`<button class="btn ghost sm" data-act="logout">${I.out}Sortir</button>`:"";
 $("#main").innerHTML=!sb?`<div class="empty">Service pas encore configuré.</div>`:!S.me?(S.jeton&&!S.charge?`<div class="empty">Chargement…</div>`:login()):CT()?tourView():S.past?pastView():home();
 const nA=S.me?fileAttente().length:0;
 if(S.me&&(!navigator.onLine||nA))$("#main").insertAdjacentHTML("afterbegin",`<div class="horsligne" role="status">${navigator.onLine?`Envoi de ${nA} marquage${nA>1?"s":""} en cours…`:`Hors connexion${nA?` : ${nA} marquage${nA>1?"s":""} enregistré${nA>1?"s":""} sur le téléphone, envoi au retour du réseau`:". Les marquages sont gardés sur le téléphone."}`}</div>`);
 $("#bottom").innerHTML=S.me&&CT()&&S.mode==="un"&&seq(CT()).length?dock():"";
 monterCartes();verrouEcran(!!(S.me&&CT()));
}
function login(){
 if(!S.noms)return `<div class="login"><h2>Connexion</h2><p class="lead">Tapez le code de votre entreprise. Le bureau vous l'a donné.</p>
  <label class="f">Code entreprise<input type="text" id="ent" class="mono" value="${esc(S.ent)}" autocomplete="organization" autocapitalize="characters" placeholder="ex. DUPONT-042" style="text-transform:uppercase;font-size:1.3rem"></label>
  <button class="btn pri full" data-act="ent">Continuer</button></div>`;
 return `<div class="login"><h2>Connexion</h2><p class="lead">Choisissez votre nom puis tapez votre code.</p>
 ${S.noms.length?`<div class="people">${S.noms.map(c=>`<button data-act="pick" data-id="${c.id}" aria-pressed="${S.pick===c.id}"><span class="av">${esc(c.nom[0]||"?")}</span>${esc(c.nom)}</button>`).join("")}</div>`:`<div class="empty">Aucun chauffeur dans cette entreprise pour l'instant.</div>`}
 <label class="f">Code à 4 chiffres<input type="password" id="pin" class="pin" inputmode="numeric" maxlength="6" autocomplete="off"></label>
 <button class="btn pri full" data-act="login" ${S.pick?"":"disabled"}>Se connecter</button>
 <button class="btn ghost sm" data-act="chEnt" style="align-self:center">Entreprise ${esc(S.ent)} · changer</button></div>`}
const longDate=d=>new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
function card(t){const [l,c]=statut(t),d=Object.keys(t.st).length,o=(t.eq||[]).map(PN);
 return `<button class="tc" data-act="open" data-id="${t.id}">
 <span class="between"><span class="tdate">${longDate(t.date)}</span><span class="chip ${c}">${l}</span></span>
 ${t.nom?`<span class="tname">${esc(t.nom)}</span>`:""}
 <span class="kv"><span><b>${t.ids.length}</b>client${t.ids.length>1?"s":""}</span><span><b>${nb(km(seq(t)))}</b>km</span><span><b>${fdur(duree(seq(t)))}</b>estimées</span></span>
 <span class="tl">${I.truck}<span>Camion <b>${esc(CAMn(t.cam))}</b></span></span>
 <span class="tl">${I.users}<span>${o.length?`Avec <b>${o.map(esc).join("</b> et <b>")}</b>`:"Seul à bord"}</span></span>
 ${d?`${progBar(t)}<span class="mono small muted">${d} / ${seq(t).length} étapes faites</span>`:""}</button>`}
/* GPS choisi par le chauffeur (gardé sur le téléphone) : Google Maps, Waze ou Plans d'Apple. */
const GPS={google:["Google Maps",(p,q)=>`https://www.google.com/maps/dir/?api=1&destination=${p||q}&travelmode=driving`],
 waze:["Waze",(p,q)=>p?`https://waze.com/ul?ll=${p}&navigate=yes`:`https://waze.com/ul?q=${q}&navigate=yes`],
 apple:["Plans",(p,q)=>`https://maps.apple.com/?daddr=${p||q}&dirflg=d`]};
const gps=()=>GPS[LS.get("ch-gps")]?LS.get("ch-gps"):"google";
const lienGPS=f=>GPS[gps()][1](aPos(f)?f.lat+","+f.lon:"",encodeURIComponent([f.adr,f.cp,f.ville].join(" ")));
const choixGPS=()=>`<div class="gpsc"><span class="small muted">Mon GPS</span><div class="seg" role="group" aria-label="GPS">${Object.entries(GPS).map(([k,[l]])=>`<button data-act="gps" data-g="${k}" aria-pressed="${gps()===k}">${l}</button>`).join("")}</div></div>`;
function home(){
 const mine=TOURS.filter(t=>t.ch===S.me&&t.envoyee).sort((a,b)=>a.date.localeCompare(b.date));
 const todo=mine.filter(t=>statut(t)[0]!=="Terminée"),done=mine.filter(t=>statut(t)[0]==="Terminée");
 return `<h2>Mes tournées</h2>
 ${todo.length?`<ul class="flist">${todo.map(t=>`<li>${card(t)}</li>`).join("")}</ul>`:`<div class="empty">Aucune tournée à faire.</div>`}
 ${done.length?`<button class="btn full" data-act="past">${I.clock}Tournées passées (${done.length})</button>`:""}
 ${choixGPS()}`}
function pastView(){const done=TOURS.filter(t=>t.ch===S.me&&t.envoyee&&statut(t)[0]==="Terminée").sort((a,b)=>b.date.localeCompare(a.date));
 return `<button class="btn ghost sm" style="padding-left:2px;align-self:flex-start" data-act="home">← Mes tournées</button><h2>Tournées passées</h2>
 <ul class="flist">${done.map(t=>`<li>${card(t)}</li>`).join("")}</ul>`}
function tourView(){
 const t=CT();if(!seq(t).length)return `<button class="btn ghost sm" style="padding-left:2px;align-self:flex-start" data-act="home">← Mes tournées</button><div class="empty">Cette tournée ne contient aucun arrêt.</div>`;
 t.i=Math.min(Math.max(0,t.i||0),seq(t).length-1);const i=t.i,f=G(seq(t)[i]),st=t.st[f.id],done=Object.keys(t.st).length;
 const head=`<div class="between"><button class="btn ghost sm" style="padding-left:2px" data-act="home">← Mes tournées</button><span class="small muted" style="text-align:right">${longDate(t.date)}</span></div>
 <div class="crew">${I.truck}<span><b>${esc(CAMn(t.cam))}</b></span>${I.users}<span><b>${equipe(t).map(esc).join("</b>, <b>")}</b></span></div>
 <div class="seg" role="group" aria-label="Affichage"><button data-act="mode" data-m="un" aria-pressed="${S.mode==="un"}">Un par un</button><button data-act="mode" data-m="tout" aria-pressed="${S.mode==="tout"}">Parcours</button></div>`;
 if(S.mode==="tout")return `${head}
 <div class="between"><span class="mono small muted">${t.ids.length} CLIENTS${t.dech?" + DÉCHETTERIE":""} · ${nb(km(seq(t)))} KM</span><span class="mono small muted">${done} traité${done>1?"s":""} sur ${seq(t).length}</span></div>
 ${progBar(t,i)}
 <div class="map stick" style="height:260px">${mapSVG(seq(t),{h:260,st:t.st,cur:i,act:"goto",fitCur:true})}</div>
 <ul class="steps">${seq(t).map((id,j)=>{const g=G(id),s=t.st[id];return `<li class="${j===i?"here":""}"><span class="k ${s==="ok"?"ok":s==="ko"?"bad":j===i?"cur":""}">${j+1}</span><button class="go" data-act="goto" data-i="${j}"><b>${esc(fullName(g))}</b><span>${esc(g.adr)}, ${esc(g.ville)}</span></button><span class="qa"><button class="y" aria-label="Fait" aria-pressed="${s==="ok"}" data-act="mark" data-id="${id}" data-v="ok">${I.check}</button><button class="n" aria-label="Pas fait" aria-pressed="${s==="ko"}" data-act="mark" data-id="${id}" data-v="ko">${I.x}</button></span></li>`}).join("")}</ul>
 ${(u=>u?`<a class="btn full" href="${esc(u.url)}" target="_blank" rel="noopener">${I.nav}Suite du trajet dans Google Maps (${u.n} arrêt${u.n>1?"s":""})</a>`:"")(trajetGoogle(t))}
 <p class="note">Touchez un client pour le repérer sur la carte. « Un par un » ouvre sa fiche. ✓ et ✗ se corrigent à tout moment.</p>`;
 return `${head}${done>=seq(t).length?bilan(t):""}<div class="between"><span class="mono small muted">ÉTAPE ${i+1} / ${seq(t).length}</span><span class="mono small muted">${done} traitée${done>1?"s":""} sur ${seq(t).length}</span></div>
 ${progBar(t,i)}
 <div class="map" style="height:200px">${mapSVG(seq(t),{h:200,st:t.st,cur:i,act:"goto",fitCur:true})}</div>
 <div class="stepcard ${st==="ok"?"ok":st==="ko"?"bad":""}">
  ${f.isDech?`<span class="chip info" style="align-self:flex-start">${I.bin} Fin de tournée : déchetterie</span>`:""}<div class="between"><p class="who">${esc(f.nom)} ${esc(f.prenom)}</p>${st?`<span class="chip ${st==="ok"?"ok":"bad"}">${st==="ok"?"Fait":"Pas fait"}</span>`:""}</div>
  <p class="lead" style="color:var(--ink)">${esc(f.adr)}<br>${esc(f.cp)} ${esc(f.ville)}</p>
  ${f.infos?`<div class="infos"><b>${f.isDech?"Horaires et consignes":"Infos"}</b>${esc(f.infos)}</div>`:""}
  <div class="two">${f.tel?`<a class="btn call" href="tel:${esc(String(f.tel).replace(/[^\d+]/g,""))}">${I.phone}<span>Appeler<small>${esc(f.tel)}</small></span></a>`:`<span></span>`}<a class="btn" href="${esc(lienGPS(f))}" target="_blank" rel="noopener">${I.nav}<span>Itinéraire<small>${GPS[gps()][0]}</small></span></a></div>
  ${!f.isDech&&mobile(f.tel)?`<a class="btn" href="${esc(lienSMS(f))}">${I.clock}Prévenir de notre arrivée (SMS)</a>`:""}
 </div>`}
/* SMS préparé dans l'appli Messages du téléphone (envoyé par le chauffeur, aucun service payant). */
const mobile=t=>/^(\+33|0033|0)[67]\d{8}$/.test(String(t||"").replace(/[^\d+]/g,""));
const lienSMS=f=>`sms:${String(f.tel).replace(/[^\d+]/g,"")}?&body=${encodeURIComponent(`Bonjour, ${S.entNom?`ici l'équipe ${S.entNom}. `:""}Nous arrivons chez vous d'ici 15 minutes environ.`)}`;
/* Suite du trajet en une fois dans Google Maps : les arrêts restants (9 étapes au plus, limite de Google), puis le dépôt. */
function trajetGoogle(t){const pos=p=>aPos(p)?p.lat+","+p.lon:"";const reste=seq(t).filter(id=>!t.st[id]).map(G).filter(g=>g&&aPos(g));if(!reste.length)return null;
 const fin=reste.length>9?reste[9]:aPos(DEPOT)?DEPOT:reste[reste.length-1],etapes=reste.slice(0,9).filter(g=>g!==fin);
 return{n:Math.min(reste.length,10),url:`https://www.google.com/maps/dir/?api=1&destination=${pos(fin)}${etapes.length?"&waypoints="+encodeURIComponent(etapes.map(pos).join("|")):""}&travelmode=driving`}}
/* Bilan affiché quand toutes les étapes sont traitées : ce qui reste, et le chemin du retour. */
function bilan(t){const ko=seq(t).filter(id=>t.st[id]==="ko").map(G).filter(Boolean),ok=seq(t).length-ko.length;
 return `<div class="bilan"><p class="who">Tournée terminée</p>
 <p class="lead" style="color:var(--ink)"><b>${ok}</b> étape${ok>1?"s":""} faite${ok>1?"s":""}${ko.length?` · <b>${ko.length}</b> pas faite${ko.length>1?"s":""}`:""}</p>
 ${ko.length?`<p class="small">À signaler au bureau : ${ko.map(g=>esc(g.isDech?g.nom:fullName(g))).join(", ")}</p>`:""}
 <div class="two">${aPos(DEPOT)?`<a class="btn pri" href="${esc(lienGPS({...DEPOT,cp:"",ville:""}))}" target="_blank" rel="noopener">${I.nav}Retour au dépôt</a>`:`<span></span>`}<button class="btn" data-act="home">Mes tournées</button></div></div>`}
function dock(){const t=CT(),id=seq(t)[t.i],s=t.st[id];
 return `<div class="dock"><div class="dock-in">
 <button class="btn" data-act="prev" aria-label="Étape précédente" ${t.i===0?"disabled":""}>${I.prev}</button>
 <button class="btn n ${s==="ko"?"":"off"}" data-act="mark" data-id="${id}" data-v="ko" data-adv="1">${I.x}Pas fait</button>
 <button class="btn y ${s==="ok"?"":"off"}" data-act="mark" data-id="${id}" data-v="ok" data-adv="1">${I.check}Fait</button>
 <button class="btn" data-act="next" aria-label="Étape suivante" ${t.i===seq(t).length-1?"disabled":""}>${I.next}</button>
 </div></div>`}
/* ---------- données ---------- */
function appliquer(d){
 S.me=d.chauffeur.id;S.entNom=d.entreprise?.nom||"";const dep=d.entreprise?.depot||{};DEPOT={lat:dep.lat,lon:dep.lon,adr:dep.adr||"Dépôt"};
 CH=[{id:d.chauffeur.id,nom:d.chauffeur.nom}];const fm=new Map(),dm=new Map();CAM=[];EQ=[];LEGS.clear();
 const anc=new Map(TOURS.map(t=>[t.id,t]));
 TOURS=d.tournees.map(x=>{x.arrets.forEach(a=>fm.set(a.id,a));if(x.dech)dm.set(x.dech.id,x.dech);
  const cam=x.camion?{id:"k"+x.id,nom:x.camion.nom,desc:x.camion.descr}:null;if(cam)CAM.push(cam);
  const eq=(x.equipiers||[]).map((n,i)=>{const e={id:`e${i}-${x.id}`,nom:n};EQ.push(e);return e.id});retenirTrace(x.trace);
  const a=anc.get(x.id),st={...(x.statuts||{}),...attente(x.id)};
  return{id:x.id,nom:"",date:x.date,ch:d.chauffeur.id,cam:cam?cam.id:"",eq,dech:x.dech?x.dech.id:"",ids:x.arrets.map(a=>a.id),envoyee:true,prog:"",st,i:a?a.i:(x.etape||0),trace:x.trace}});
 F=[...fm.values()];DECH=[...dm.values()];if(S.tour&&!CT())S.tour=null}
async function charger(){if(!S.jeton||!sb)return;
 const {data,error}=await sb.rpc("chauffeur_tournees",{p_jeton:S.jeton});
 if(error){if(/Session expirée/.test(error.message)||error.code==="28000"){deconnecter();toast("Session expirée, reconnectez-vous.")}else toast(navigator.onLine?error.message:"Hors connexion : affichage de la dernière version.");
  const c=LS.get("ch-cache");if(c&&!S.me)try{appliquer(JSON.parse(c))}catch(e){}}
 else{appliquer(data);LS.set("ch-cache",JSON.stringify(data))}
 S.charge=true;render()}
function deconnecter(){if(S.jeton&&sb)sb.rpc("chauffeur_deconnexion",{p_jeton:S.jeton});S.jeton=null;S.me=null;S.tour=null;LS.set("ch-jeton",null);LS.set("ch-cache",null);LS.set("ch-file",null);S.charge=true}

/* Marquages en attente (hors connexion) : renvoyés dès que le réseau revient. */
const fileAttente=()=>{try{return JSON.parse(LS.get("ch-file")||"[]")}catch(e){return[]}};
function attente(tid){const o={};fileAttente().filter(x=>x.t===tid&&x.a).forEach(x=>{if(x.v)o[x.a]=x.v;else delete o[x.a]});return o}
let envoi=false;
async function vider(){if(envoi||!S.jeton)return;envoi=true;try{let f=fileAttente();
 while(f.length){const x=f[0];const {error}=await sb.rpc("chauffeur_marquer",{p_jeton:S.jeton,p_tournee:x.t,p_arret:x.a||null,p_valeur:x.v||"",p_etape:x.e??null});
  if(error){if(!navigator.onLine||/fetch|network/i.test(error.message))break;console.warn(error)}
  f=fileAttente().slice(1);LS.set("ch-file",JSON.stringify(f))}}finally{envoi=false;if(S.me&&!fileAttente().length&&$(".horsligne"))render()}}
function pousser(x){const f=fileAttente();if(x.a==null){const k=f.findIndex(y=>y.t===x.t&&y.a==null);if(k>=0)f.splice(k,1)}f.push(x);LS.set("ch-file",JSON.stringify(f));vider()}
let etapeT=null;const noterEtape=t=>{clearTimeout(etapeT);etapeT=setTimeout(()=>pousser({t:t.id,e:t.i}),800)};

function go(fn){fn();render();scrollTo({top:0})}
document.addEventListener("carte-choix",e=>{const t=CT();if(!t||e.detail.act!=="goto")return;t.i=e.detail.i;noterEtape(t);render();if(S.mode==="un")scrollTo({top:0,behavior:"smooth"})});
document.addEventListener("click",async e=>{
 const el=e.target.closest("[data-act]");if(!el)return;const a=el.dataset.act,t=CT();
 switch(a){
  case "ent":{const c=$("#ent").value.trim().toUpperCase();if(!c){toast("Tapez le code entreprise.");return}
   const {data,error}=await sb.rpc("chauffeur_noms",{p_code:c});if(error){toast(navigator.onLine?error.message:"Pas de connexion Internet.");return}
   if(!data.length){toast("Code entreprise inconnu, ou aucun chauffeur.");return}
   S.ent=c;LS.set("ch-entreprise",c);S.noms=data;if(!data.some(x=>x.id===S.pick))S.pick=data.length===1?data[0].id:"";render();setTimeout(()=>$("#pin")?.focus(),0);break}
  case "chEnt":S.noms=null;render();break;
  case "pick":S.pick=el.dataset.id;LS.set("ch-nom",S.pick);render();setTimeout(()=>$("#pin")?.focus(),0);break;
  case "login":{const v=$("#pin").value.trim();if(!v){toast("Tapez votre code.");return}
   const {data,error}=await sb.rpc("chauffeur_connexion",{p_code_entreprise:S.ent,p_chauffeur:S.pick,p_code:v});
   if(error){toast(error.message,4000);return}if(!data){toast("Code incorrect");$("#pin").value="";return}
   S.jeton=data;LS.set("ch-jeton",data);Suivi.evenement("chauffeur_connexion");S.charge=false;render();await charger();break}
  case "logout":go(deconnecter);break;
  case "open":go(()=>{S.tour=el.dataset.id;S.mode="un"});break;
  case "home":go(()=>{S.tour=null;S.past=false});charger();break;
  case "past":go(()=>S.past=true);break;
  case "mode":go(()=>S.mode=el.dataset.m);break;
  case "gps":LS.set("ch-gps",el.dataset.g);render();toast("Itinéraires ouverts avec "+GPS[el.dataset.g][0]);break;
  case "prev":if(t.i>0){t.i--;noterEtape(t)}render();break;
  case "next":if(t.i<seq(t).length-1){t.i++;noterEtape(t)}render();break;
  case "goto":t.i=+el.dataset.i;noterEtape(t);render();if(S.mode==="un")scrollTo({top:0,behavior:"smooth"});break;
  case "mark":{const id=el.dataset.id,v=el.dataset.v,adv=!!el.dataset.adv;
   if(t.st[id]===v&&!adv)delete t.st[id];else{t.st[id]=v;Suivi.evenement("arret_marque",{resultat:v})}
   if(adv&&t.i<seq(t).length-1){t.i++;toast(v==="ok"?"Fait. Étape suivante":"Pas fait. Étape suivante")}
   else if(adv&&Object.keys(t.st).length===seq(t).length)toast("Toutes les étapes sont traitées");
   pousser({t:t.id,a:id,v:t.st[id]||"",e:t.i});render();break}
 }
});
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.id==="pin")$('[data-act="login"]').click();if(e.key==="Enter"&&e.target.id==="ent")$('[data-act="ent"]').click()});
addEventListener("online",()=>{vider().then(render);charger()});
addEventListener("offline",render);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&S.jeton){vider();charger()}});
setInterval(()=>{if(document.visibilityState==="visible"&&S.jeton&&!CT())charger()},120000);
render();if(S.jeton)vider().then(charger);else S.charge=true;
