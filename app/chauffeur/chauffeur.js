/* Appli chauffeur : connexion par code entreprise + nom + code, uniquement ses tournées.
   Les données passent par les fonctions chauffeur_* de la base (jamais les fiches complètes). */
const LS={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
const sb=CONFIG.supabaseUrl&&typeof supabase!=="undefined"?supabase.createClient(CONFIG.supabaseUrl,CONFIG.supabaseCle,{auth:{persistSession:false}}):null;
const S={me:null,jeton:LS.get("ch-jeton"),ent:LS.get("ch-entreprise")||"",noms:null,pick:LS.get("ch-nom")||"",tour:null,mode:"un",entNom:"",charge:false};
const CT=()=>T(S.tour);
function render(){
 $("#sub").textContent=S.me?`${S.entNom?S.entNom+" · ":""}${CHn(S.me)}`:"Appli chauffeur";
 $("#topR").innerHTML=S.me?`<button class="btn ghost sm" data-act="logout">${I.out}Sortir</button>`:"";
 $("#main").innerHTML=!sb?`<div class="empty">Service pas encore configuré.</div>`:!S.me?(S.jeton&&!S.charge?`<div class="empty">Chargement…</div>`:login()):CT()?(S.synth?synthView():tourView()):S.past?pastView():home();
 $("#bottom").innerHTML=S.me&&CT()&&!S.synth&&S.mode==="un"&&seq(CT()).length?dock():"";
 monterCartes();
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
 <span class="kv"><span><b>${t.ids.length}</b>client${t.ids.length>1?"s":""}</span><span><b>${nb(km(seq(t)))}</b>km</span><span><b>${fdur(duree(seq(t),t))}</b>estimées</span></span>
 <span class="tl">${I.truck}<span>Camion <b>${esc(CAMn(t.cam))}</b></span></span>
 <span class="tl">${I.users}<span>${o.length?`Avec <b>${o.map(esc).join("</b> et <b>")}</b>`:"Seul à bord"}</span></span>
 ${d?`${progBar(t)}<span class="mono small muted">${d} / ${seq(t).length} étapes faites</span>`:""}</button>`}
function home(){
 const mine=TOURS.filter(t=>t.ch===S.me&&t.envoyee).sort((a,b)=>a.date.localeCompare(b.date));
 const todo=mine.filter(t=>statut(t)[0]!=="Terminée"),done=mine.filter(t=>statut(t)[0]==="Terminée");
 return `<h2>Mes tournées</h2>
 ${todo.length?`<ul class="flist">${todo.map(t=>`<li>${card(t)}</li>`).join("")}</ul>`:`<div class="empty">Aucune tournée à faire.</div>`}
 ${done.length?`<button class="btn full" data-act="past">${I.clock}Tournées passées (${done.length})</button>`:""}`}
function pastView(){const done=TOURS.filter(t=>t.ch===S.me&&t.envoyee&&statut(t)[0]==="Terminée").sort((a,b)=>b.date.localeCompare(a.date));
 return `<button class="btn ghost sm" style="padding-left:2px;align-self:flex-start" data-act="home">← Mes tournées</button><h2>Tournées passées</h2>
 <ul class="flist">${done.map(t=>`<li>${card(t)}</li>`).join("")}</ul>`}
function tourView(){
 const t=CT();if(!seq(t).length)return `<button class="btn ghost sm" style="padding-left:2px;align-self:flex-start" data-act="home">← Mes tournées</button><div class="empty">Cette tournée ne contient aucun arrêt.</div>`;
 t.i=Math.min(Math.max(0,t.i||0),seq(t).length-1);const i=t.i,f=G(seq(t)[i]),st=t.st[f.id],done=Object.keys(t.st).length;
 const head=`<div class="between"><button class="btn ghost sm" style="padding-left:2px" data-act="home">← Mes tournées</button><span class="small muted" style="text-align:right">${longDate(t.date)}</span></div>
 <div class="crew">${I.truck}<span><b>${esc(CAMn(t.cam))}</b></span>${I.users}<span><b>${equipe(t).map(esc).join("</b>, <b>")}</b></span></div>
 ${blocDepart(t)}
 <div class="seg" role="group" aria-label="Affichage"><button data-act="mode" data-m="un" aria-pressed="${S.mode==="un"}">Un par un</button><button data-act="mode" data-m="tout" aria-pressed="${S.mode==="tout"}">Parcours</button></div>`;
 if(S.mode==="tout")return `${head}
 <div class="between"><span class="mono small muted">${t.ids.length} CLIENTS${t.dech?" + DÉCHETTERIE":""} · ${nb(km(seqFaite(t)))} KM</span><span class="mono small muted">${done} traité${done>1?"s":""} sur ${seq(t).length}</span></div>
 ${progBar(t,i)}
 <div class="map stick" style="height:260px">${mapSVG(seq(t),{h:260,st:t.st,cur:i,act:"goto",fitCur:true})}</div>
 <ul class="steps">${seq(t).map((id,j)=>{const g=G(id),s=t.st[id];return `<li class="${j===i?"here":""}"><span class="k ${stCl(s)||(j===i?"cur":"")}">${j+1}</span><button class="go" data-act="goto" data-i="${j}"><b>${esc(fullName(g))}</b><span>${s==="saute"?`<b>Pas allé</b>${t.motifs[id]?" · "+esc(t.motifs[id]):""} · `:""}${esc(g.adr)}, ${esc(g.ville)}</span></button><span class="qa"><button class="y" aria-label="Fait" aria-pressed="${s==="ok"}" data-act="mark" data-id="${id}" data-v="ok">${I.check}</button><button class="n" aria-label="Pas fait" aria-pressed="${s==="ko"}" data-act="mark" data-id="${id}" data-v="ko">${I.x}</button></span></li>`}).join("")}</ul>
 ${blocRetour(t)}
 <p class="note">Touchez un client pour le repérer sur la carte. « Un par un » ouvre sa fiche. ✓ et ✗ se corrigent à tout moment.</p>`;
 return `${head}<div class="between"><span class="mono small muted">ÉTAPE ${i+1} / ${seq(t).length}</span><span class="mono small muted">${done} traitée${done>1?"s":""} sur ${seq(t).length}</span></div>
 ${progBar(t,i)}
 <div class="map" style="height:200px">${mapSVG(seq(t),{h:200,st:t.st,cur:i,act:"goto",fitCur:true})}</div>
 <div class="stepcard ${stCl(st)}">
  ${f.isDech?`<span class="chip info" style="align-self:flex-start">${I.bin} Fin de tournée : déchetterie</span>`:""}<div class="between"><p class="who">${esc(f.nom)} ${esc(f.prenom)}</p>${st?`<span class="chip ${stCl(st)}">${ST_LIB[st]}</span>`:""}</div>
  ${st==="saute"?`<p class="small muted" style="margin:0">Vous n'y êtes pas allé${t.motifs[f.id]?` : ${esc(t.motifs[f.id])}`:""}. Touchez « Fait » ou « Pas fait » si vous y passez finalement.</p>`:""}
  ${(()=>{const p=passages(seq(t),t)[f.id],y=!f.isDech&&(TY(f.type_id)||TY(t.type));return p||y?`<span class="row small" style="gap:8px">${y?typeChip(y.id):""}${p?`<span class="muted">Arrivée prévue vers <b class="mono" style="color:var(--ink)">${hfr(p.arrivee)}</b></span>`:""}</span>`:""})()}
  <p class="lead" style="color:var(--ink)">${esc(f.adr)}<br>${esc(f.cp)} ${esc(f.ville)}</p>
  ${f.infos?`<div class="infos"><b>${f.isDech?"Horaires et consignes":"Infos"}</b>${esc(f.infos)}</div>`:""}
  <div class="two">${f.tel?`<a class="btn call" href="tel:${esc(String(f.tel).replace(/[^\d+]/g,""))}">${I.phone}<span>Appeler<small>${esc(f.tel)}</small></span></a>`:`<span></span>`}<a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${aPos(f)?f.lat+","+f.lon:encodeURIComponent([f.adr,f.cp,f.ville].join(" "))}&travelmode=driving" target="_blank" rel="noopener">${I.nav}Itinéraire</a></div>
  ${f.isDech?"":blocChamps(t,f)}
  ${st==="saute"?"":S.base12?blocPhoto(t,f.id):""}
  ${t.pointe&&!st?S.saut===f.id?`<div class="saut"><label class="f">Pourquoi ? (facultatif)<input type="text" id="motif" maxlength="300" placeholder="ex. route barrée, client absent prévenu"></label>
   <div class="row"><button class="btn" data-act="sautNon">Retour</button><button class="btn pri" data-act="sauter" data-id="${esc(f.id)}">Confirmer : je n'y vais pas</button></div></div>`
   :`<button class="btn ghost sm" style="align-self:flex-start" data-act="sautOui" data-id="${esc(f.id)}">${I.next}Je n'y vais pas</button>`:""}
 </div>${i===seq(t).length-1||done===seq(t).length?blocRetour(t):""}`}
/* ---------- champs du type : montrés, ou à remplir sur place ---------- */
const sansVide=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>!vide(v)));
const fileDonnees=()=>{try{return JSON.parse(LS.get("ch-donnees")||"[]")}catch(e){return[]}};
function blocChamps(t,f){const cs=champsDe(f.type_id||t.type);if(!cs.length)return"";const d={...(f.donnees||{}),...((t.saisies||{})[f.id]||{})};
 const vus=cs.filter(c=>c.qui==="voit"&&!vide(d[c.id])),aRemplir=cs.filter(c=>c.qui==="remplit"),att=fileDonnees().some(x=>x.t===t.id&&x.f===f.id);
 return `${vus.length?`<dl class="champs-ch">${vus.map(c=>`<div><dt>${esc(c.libelle)}</dt><dd>${esc(valeurLisible(c,d[c.id]))}</dd></div>`).join("")}</dl>`:""}
 ${aRemplir.length?`<details class="a-remplir" ${aRemplir.some(c=>vide(d[c.id]))?"open":""}><summary>À remplir sur place${aRemplir.every(c=>!vide(d[c.id]))?" · rempli":""}</summary>
  <div class="champs-saisie">${aRemplir.map(c=>saisieChamp(c,d[c.id],"cx-")).join("")}</div>
  <button class="btn pri full" data-act="saveDonnees" data-id="${esc(f.id)}">${I.check}Enregistrer${att?" (en attente d'envoi)":""}</button></details>`:""}`}
let envoiDonnees=false;
async function viderDonnees(){if(envoiDonnees||!S.jeton||!sb)return;envoiDonnees=true;
 try{for(const x of fileDonnees()){const {error}=await sb.rpc("chauffeur_donnees",{p_jeton:S.jeton,p_tournee:x.t,p_fiche:x.f,p_donnees:x.d});
   if(error&&(!navigator.onLine||/fetch|network|function|schema cache/i.test(error.message)))break;if(error)console.warn(error);
   LS.set("ch-donnees",JSON.stringify(fileDonnees().filter(y=>!(y.t===x.t&&y.f===x.f&&y.le===x.le))))}}
 finally{envoiDonnees=false}}

/* ---------- départ et retour au dépôt ----------
   Heures réelles pointées par le chauffeur (servent au bilan). Hors réseau, le pointage attend sur le téléphone avec son heure. */
const filePointages=()=>{try{return JSON.parse(LS.get("ch-pointages")||"[]")}catch(e){return[]}};
const pointagesEnAttente=tid=>{const o={};filePointages().filter(x=>x.t===tid).forEach(x=>{if(x.q==="remarque"){o.remarque=x.txt;return}const d=x.q==="depart";o[d?"parti":"rentre"]=x.le;if(!x.le)o[d?"kmDep":"kmRet"]=null;else if(x.km!=null)o[d?"kmDep":"kmRet"]=x.km});return o};
function pointer(t,q,le,km){const d=q==="depart";t[d?"parti":"rentre"]=le;if(!le)t[d?"kmDep":"kmRet"]=null;else if(km!=null)t[d?"kmDep":"kmRet"]=km;
 const f=filePointages().filter(x=>!(x.t===t.id&&x.q===q));f.push({t:t.id,q,le,km:le?t[d?"kmDep":"kmRet"]:null});LS.set("ch-pointages",JSON.stringify(f));viderPointages().then(render)}
function remarquer(t,txt){t.remarque=txt;const f=filePointages().filter(x=>!(x.t===t.id&&x.q==="remarque"));f.push({t:t.id,q:"remarque",txt});LS.set("ch-pointages",JSON.stringify(f));viderPointages().then(render)}
let envoiPointages=false;
async function viderPointages(){if(envoiPointages||!S.jeton||!sb)return;envoiPointages=true;
 try{for(const x of filePointages()){const {error}=x.q==="remarque"?await sb.rpc("chauffeur_remarque",{p_jeton:S.jeton,p_tournee:x.t,p_texte:x.txt}):await sb.rpc("chauffeur_pointer",{p_jeton:S.jeton,p_tournee:x.t,p_quoi:x.q,p_quand:x.le,p_compteur:x.km??null});
   if(error&&(!navigator.onLine||/fetch|network|function|schema cache/i.test(error.message)))break;if(error)console.warn(error);
   LS.set("ch-pointages",JSON.stringify(filePointages().filter(y=>JSON.stringify(y)!==JSON.stringify(x))))}}
 finally{envoiPointages=false}}
const enAttenteP=(t,q)=>filePointages().some(x=>x.t===t.id&&x.q===q);
const champCompteur=(q,val,ph)=>`<label class="f compteur">Compteur du camion (km)<input type="text" inputmode="numeric" id="cpt-${q}" value="${val!=null?val:""}" placeholder="${ph!=null?"au moins "+ph:"ex. 123456"}" autocomplete="off"></label>`;
function blocDepart(t){if(!t.pointe)return"";
 if(t.parti)return `<p class="small muted pointage">${I.clock}<span>Parti du dépôt à <b>${heureDe(t.parti)}</b>${t.kmDep!=null?` · compteur <b>${nb(t.kmDep)} km</b>`:""}${enAttenteP(t,"depart")?" · en attente d'envoi":""}</span></p>
  ${(t.kmDep==null||S.corrDep===t.id)&&!t.rentre?`<div class="pointer petit">${champCompteur("depart",t.kmDep??t.compteur,null)}<button class="btn" data-act="pointer" data-q="depart">Noter</button></div>`
   :t.kmDep!=null&&!t.rentre?`<button class="btn ghost sm lien" data-act="corrDep">Corriger le compteur de départ</button>`:""}`;
 return `<div class="pointer"><span>${I.truck}<span><b>Au départ du dépôt</b><br><span class="small muted">L'heure et le compteur sont notés pour le bilan.</span></span></span>
  <div class="pointer-f">${champCompteur("depart",t.compteur,null)}<button class="btn pri" data-act="pointer" data-q="depart">Je pars</button></div></div>`}
const boutonSynth=t=>t.pointe?`<button class="btn full" data-act="synth">${I.doc}Fiche de synthèse et remarque</button>`:"";
function blocRetour(t){if(!t.pointe)return"";return blocRetour0(t)+boutonSynth(t)}
function blocRetour0(t){
 if(t.rentre)return `<div class="pointer fait"><span>${I.check}<span><b>Rentré au dépôt à ${heureDe(t.rentre)}</b>${tempsReel(t)||kmReel(t)!=null?`<br><span class="small muted">Tournée faite${tempsReel(t)?` en ${fdur(tempsReel(t))}`:""}${kmReel(t)!=null?`, ${nb(kmReel(t))} km au compteur`:""}</span>`:""}${enAttenteP(t,"retour")?`<br><span class="small muted">En attente d'envoi</span>`:""}</span></span><button class="btn ghost sm" data-act="pointer" data-q="retour" data-v="0">Annuler</button></div>`;
 return `<div class="pointer"><span>${I.truck}<span><b>Retour au dépôt</b><br><span class="small muted">Touchez en arrivant : l'heure et le compteur sont notés.</span></span></span>
  <div class="pointer-f">${champCompteur("retour",null,t.kmDep)}<button class="btn pri" data-act="pointer" data-q="retour">Je suis rentré</button></div></div>`}

/* ---------- fiche de synthèse (à montrer à la déchetterie) ---------- */
function synthView(){const t=CT(),s=synthese(t),D_=t.dech&&D(t.dech),nom=id=>{const g=G(id);return g?(g.isDech?g.nom:fullName(g)):""};
 return `<button class="btn ghost sm" style="padding-left:2px;align-self:flex-start" data-act="synth" data-v="0">← La tournée</button>
 <h2>Fiche de synthèse</h2>
 <p class="small muted" style="margin:0">${longDate(t.date)} · ${esc(CAMn(t.cam))} · ${equipe(t).map(esc).join(", ")}${D_?` · ${esc(D_.nom)}`:""}</p>
 <div class="card synth"><h3>Ramassé</h3>
  ${s.cats.length?`<table class="syn">${s.cats.map(e=>`<tr><th>${esc(e.lib)}</th><td>${valUnite(e)}</td></tr>`).join("")}</table>`:`<p class="small muted">Aucune quantité saisie sur les étapes faites.</p>`}
  ${s.autres.length?`<table class="syn petit">${s.autres.map(e=>`<tr><th>${esc(e.lib)}</th><td>${valUnite(e)}</td></tr>`).join("")}</table>`:""}</div>
 <div class="card"><div class="kv"><span><b>${s.faits.length}</b>fait${s.faits.length>1?"s":""}</span><span><b>${s.pasFaits.length}</b>pas fait${s.pasFaits.length>1?"s":""}</span><span><b>${s.sautes.length}</b>pas allé${s.sautes.length>1?"s":""}</span>${s.restants.length?`<span><b>${s.restants.length}</b>à traiter</span>`:""}</div>
  ${[...s.pasFaits,...s.sautes].length?`<ul class="small" style="margin:8px 0 0;padding-left:18px">${[...s.pasFaits,...s.sautes].map(id=>`<li>${esc(nom(id))} : ${ST_LIB[t.st[id]]}${t.motifs[id]?` (${esc(t.motifs[id])})`:""}</li>`).join("")}</ul>`:""}
  <p class="small" style="margin:8px 0 0">${t.parti?`Départ ${heureDe(t.parti)}`:"Départ non noté"}${t.rentre?` · retour ${heureDe(t.rentre)}`:""}${t.kmDep!=null?` · compteur ${nb(t.kmDep)}${t.kmRet!=null?` → ${nb(t.kmRet)} km (${nb(kmReel(t)??0)} km)`:" km"}`:""}</p></div>
 <div class="card"><label class="f">Remarque<textarea id="remarque" rows="4" maxlength="2000" placeholder="ex. bac cassé rue Grande, client absent, benne pleine…">${esc(t.remarque||"")}</textarea></label>
  <button class="btn pri" style="align-self:flex-start" data-act="saveRemarque">Enregistrer la remarque</button></div>`}

/* ---------- photo de preuve ----------
   Prise au passage, réduite et horodatée sur l'image, puis envoyée ; hors réseau, elle attend sur le téléphone. */
const filePhotos=()=>{try{return JSON.parse(LS.get("ch-photos")||"[]")}catch(e){return[]}};
const photosEnvoyees=tid=>{const o={};filePhotos().filter(x=>x.t===tid).forEach(x=>o[x.a]=x.le);return o};
function blocPhoto(t,id){const le=t.preuves&&t.preuves[id],att=filePhotos().some(x=>x.t===t.id&&x.a===id);
 return `<div class="photo-preuve"><label class="btn ${le?"":"pri"}" for="photoPreuve">${I.cam}${le?"Reprendre la photo":"Photo de preuve"}</label><input type="file" id="photoPreuve" accept="image/*" capture="environment" hidden data-id="${esc(id)}">
 ${le?`<span class="small ${att?"muted":""}">${att?"En attente d'envoi · ":""}Prise le ${new Date(le).toLocaleString("fr-FR",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</span>`:`<span class="small muted">Horodatée, visible au bureau.</span>`}</div>`}
async function reduirePhoto(file,le){const url=URL.createObjectURL(file);
 try{const img=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ko(new Error("Photo illisible"));i.src=url});
  for(const [max,q] of [[1280,.62],[1024,.55],[800,.5],[640,.45]]){const k=Math.min(1,max/Math.max(img.width,img.height)),w=Math.round(img.width*k),h=Math.round(img.height*k);
   const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.drawImage(img,0,0,w,h);
   const txt=new Date(le).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}),fs=Math.max(14,Math.round(w/32));
   x.font=`600 ${fs}px sans-serif`;const tw=x.measureText(txt).width;x.fillStyle="rgba(0,0,0,.55)";x.fillRect(w-tw-fs*1.2,h-fs*1.9,tw+fs*1.2,fs*1.9);
   x.fillStyle="#fff";x.textBaseline="middle";x.fillText(txt,w-tw-fs*.6,h-fs*.95);
   const d=c.toDataURL("image/jpeg",q);if(d.length<850000)return d}
  throw new Error("Photo trop lourde")}finally{URL.revokeObjectURL(url)}}
let envoiPhotos=false;
async function viderPhotos(){if(envoiPhotos||!S.jeton||!sb)return;envoiPhotos=true;
 try{for(const x of filePhotos()){const {error}=await sb.rpc("chauffeur_preuve",{p_jeton:S.jeton,p_tournee:x.t,p_arret:x.a,p_image:x.img,p_prise:x.le});
   if(error&&(!navigator.onLine||/fetch|network|function|schema cache/i.test(error.message)))break;
   if(error)console.warn(error);  // refusée (tournée retirée, base pas à jour) : abandonnée pour ne pas bloquer la file
   LS.set("ch-photos",JSON.stringify(filePhotos().filter(y=>!(y.t===x.t&&y.a===x.a&&y.le===x.le))))}}
 finally{envoiPhotos=false;render()}}
document.addEventListener("change",async e=>{if(e.target.id!=="photoPreuve"||!e.target.files.length)return;const t=CT();if(!t)return;
 const file=e.target.files[0],id=e.target.dataset.id;e.target.value="";const le=new Date().toISOString();
 try{const img=await reduirePhoto(file,le);const f=filePhotos().filter(x=>!(x.t===t.id&&x.a===id));f.push({t:t.id,a:id,img,le});
  try{localStorage.setItem("ch-photos",JSON.stringify(f))}catch(_){toast("Mémoire du téléphone pleine : reconnectez-vous pour envoyer les photos en attente.",5000);return}
  t.preuves={...(t.preuves||{}),[id]:le};Suivi.evenement("photo_preuve");toast(navigator.onLine?"Photo enregistrée":"Photo gardée sur le téléphone : envoi au retour du réseau");render();viderPhotos()}
 catch(err){toast(err.message,4000)}});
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
 CH=[{id:d.chauffeur.id,nom:d.chauffeur.nom}];TYPES=d.types||[];S.base12="types" in d;/* base à jour : photos et champs */const fm=new Map(),dm=new Map();CAM=[];EQ=[];LEGS.clear();
 const anc=new Map(TOURS.map(t=>[t.id,t]));
 TOURS=d.tournees.map(x=>{x.arrets.forEach(a=>fm.set(a.id,a));if(x.dech)dm.set(x.dech.id,x.dech);
  const cam=x.camion?{id:"k"+x.id,nom:x.camion.nom,desc:x.camion.descr}:null;if(cam)CAM.push(cam);
  const eq=(x.equipiers||[]).map((n,i)=>{const e={id:`e${i}-${x.id}`,nom:n};EQ.push(e);return e.id});retenirTrace(x.trace);
  const a=anc.get(x.id),st={...(x.statuts||{}),...attente(x.id)};
  return{id:x.id,nom:"",type:x.type||"",depart:x.depart||"",preuves:{...(x.preuves||{}),...photosEnvoyees(x.id)},pointe:"parti_le" in x,parti:x.parti_le||null,rentre:x.rentre_le||null,kmDep:x.km_depart??null,kmRet:x.km_retour??null,remarque:x.remarque||"",saisies:{...(x.saisies||{})},compteur:x.camion&&x.camion.compteur||null,motifs:{...(x.motifs||{}),...motifsEnAttente(x.id)},...pointagesEnAttente(x.id),date:x.date,ch:d.chauffeur.id,cam:cam?cam.id:"",eq,dech:x.dech?x.dech.id:"",ids:x.arrets.map(a=>a.id),envoyee:true,prog:"",st,i:a?a.i:(x.etape||0),trace:x.trace}});
 F=[...fm.values()];fileDonnees().forEach(x=>{const t=TOURS.find(y=>y.id===x.t);if(t)t.saisies[x.f]=sansVide({...(t.saisies[x.f]||{}),...x.d})});DECH=[...dm.values()];if(S.tour&&!CT())S.tour=null}
async function charger(){if(!S.jeton||!sb)return;
 const {data,error}=await sb.rpc("chauffeur_tournees",{p_jeton:S.jeton});
 if(error){if(/Session expirée/.test(error.message)||error.code==="28000"){deconnecter();toast("Session expirée, reconnectez-vous.")}else toast(navigator.onLine?error.message:"Hors connexion : affichage de la dernière version.");
  const c=LS.get("ch-cache");if(c&&!S.me)try{appliquer(JSON.parse(c))}catch(e){}}
 else{appliquer(data);LS.set("ch-cache",JSON.stringify(data))}
 S.charge=true;render()}
function deconnecter(){if(S.jeton&&sb)sb.rpc("chauffeur_deconnexion",{p_jeton:S.jeton});S.jeton=null;S.me=null;S.tour=null;LS.set("ch-jeton",null);LS.set("ch-cache",null);LS.set("ch-file",null);LS.set("ch-photos",null);LS.set("ch-donnees",null);LS.set("ch-pointages",null);S.charge=true}

/* Marquages en attente (hors connexion) : renvoyés dès que le réseau revient. */
const fileAttente=()=>{try{return JSON.parse(LS.get("ch-file")||"[]")}catch(e){return[]}};
function attente(tid){const o={};fileAttente().filter(x=>x.t===tid&&x.a).forEach(x=>{if(x.v)o[x.a]=x.v;else delete o[x.a]});return o}
function motifsEnAttente(tid){const o={};fileAttente().filter(x=>x.t===tid&&x.a).forEach(x=>{if(x.v==="saute"&&x.m)o[x.a]=x.m;else delete o[x.a]});return o}
let envoi=false;
async function vider(){if(envoi||!S.jeton)return;envoi=true;try{let f=fileAttente();
 while(f.length){const x=f[0];const {error}=await sb.rpc("chauffeur_marquer",{p_jeton:S.jeton,p_tournee:x.t,p_arret:x.a||null,p_valeur:x.v||"",p_etape:x.e??null,...(x.v==="saute"?{p_motif:x.m||null}:{})});
  if(error){if(!navigator.onLine||/fetch|network/i.test(error.message))break;console.warn(error)}
  f=fileAttente().slice(1);LS.set("ch-file",JSON.stringify(f))}}finally{envoi=false}}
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
  case "open":go(()=>{S.tour=el.dataset.id;S.mode="un";S.synth=false});break;
  case "home":go(()=>{S.tour=null;S.past=false;S.synth=false});charger();break;
  case "synth":go(()=>S.synth=el.dataset.v!=="0");break;
  case "saveRemarque":{const txt=($("#remarque")?.value||"").trim().slice(0,2000);remarquer(t,txt);toast(navigator.onLine?"Remarque enregistrée":"Gardée sur le téléphone : envoi au retour du réseau");render();break}
  case "corrDep":S.corrDep=t.id;render();setTimeout(()=>$("#cpt-depart")?.focus(),0);break;
  case "past":go(()=>S.past=true);break;
  case "mode":go(()=>S.mode=el.dataset.m);break;
  case "prev":if(t.i>0){t.i--;noterEtape(t)}render();break;
  case "next":if(t.i<seq(t).length-1){t.i++;noterEtape(t)}render();break;
  case "goto":t.i=+el.dataset.i;noterEtape(t);render();if(S.mode==="un")scrollTo({top:0,behavior:"smooth"});break;
  case "saveDonnees":{const f=G(el.dataset.id);if(!f)return;const d={};champsDe(f.type_id||t.type).filter(c=>c.qui==="remplit").forEach(c=>{const v=lireChamp(c,"cx-");if(v!==undefined)d[c.id]=vide(v)?null:v});
   t.saisies[f.id]=sansVide({...(t.saisies[f.id]||{}),...d});const anc=fileDonnees(),q=anc.filter(x=>!(x.t===t.id&&x.f===f.id));q.push({t:t.id,f:f.id,d:{...(anc.find(x=>x.t===t.id&&x.f===f.id)||{}).d,...d},le:Date.now()});LS.set("ch-donnees",JSON.stringify(q));
   toast(navigator.onLine?"Enregistré":"Gardé sur le téléphone : envoi au retour du réseau");render();viderDonnees().then(render);break}
  case "pointer":{const q=el.dataset.q,efface=el.dataset.v==="0",champ=$("#cpt-"+q);let k=null;
   if(champ&&champ.value.trim()!==""){k=Math.round(+champ.value.replace(/\s/g,"").replace(",","."));if(!Number.isFinite(k)||k<0||k>9999999){toast("Compteur illisible.");champ.focus();return}}
   if(k!=null&&q==="retour"&&t.kmDep!=null&&k<t.kmDep){toast(`Le compteur au retour doit être au moins celui du départ (${nb(t.kmDep)} km).`,4500);champ.focus();return}
   if(k!=null&&q==="depart"&&t.kmRet!=null&&k>t.kmRet){toast(`Le compteur au départ dépasse celui du retour (${nb(t.kmRet)} km).`,4500);champ.focus();return}
   // Plus bas que le dernier relevé du camion : accepté après confirmation (le relevé précédent était peut-être faux).
   if(k!=null&&q==="depart"&&t.compteur!=null&&k<t.compteur&&S.confCpt!==t.id+":"+k){S.confCpt=t.id+":"+k;toast(`Plus bas que le dernier relevé de ce camion (${nb(t.compteur)} km). Touchez encore pour confirmer.`,5000);return}
   S.confCpt=null;if(q==="depart")S.corrDep=null;
   const deja=q==="depart"?t.parti:t.rentre,le=efface?null:(deja||new Date().toISOString());pointer(t,q,le,efface?null:k);
   toast(efface?(q==="retour"?"Retour annulé":"Départ annulé"):deja?"Compteur noté":q==="retour"?`Retour au dépôt noté à ${heureDe(le)}`:`Départ noté à ${heureDe(le)}`);render();break}
  case "sautOui":S.saut=el.dataset.id;render();setTimeout(()=>$("#motif")?.focus(),0);break;
  case "sautNon":S.saut=null;render();break;
  case "sauter":{const id=el.dataset.id,m=($("#motif")?.value||"").trim();S.saut=null;if(t.pointe&&!t.parti)pointer(t,"depart",new Date().toISOString());
   t.st[id]="saute";if(m)t.motifs[id]=m;else delete t.motifs[id];Suivi.evenement("arret_marque",{resultat:"saute"});
   const nx=seq(t).findIndex((x,j)=>j>t.i&&!t.st[x]);if(nx>=0)t.i=nx;else if(t.i<seq(t).length-1)t.i++;
   pousser({t:t.id,a:id,v:"saute",e:t.i,m:m||null});toast(nx>=0?"Étape passée. Direction l'étape suivante":"Étape passée");render();scrollTo({top:0,behavior:"smooth"});break}
  case "mark":{const id=el.dataset.id,v=el.dataset.v,adv=!!el.dataset.adv;if(t.pointe&&!t.parti)pointer(t,"depart",new Date().toISOString());  // 1re étape traitée sans départ pointé
   if(t.st[id]===v&&!adv)delete t.st[id];else{t.st[id]=v;Suivi.evenement("arret_marque",{resultat:v})}delete t.motifs[id];
   if(adv&&t.i<seq(t).length-1){t.i++;toast(v==="ok"?"Fait. Étape suivante":"Pas fait. Étape suivante")}
   else if(adv&&Object.keys(t.st).length===seq(t).length)toast("Toutes les étapes sont traitées");
   pousser({t:t.id,a:id,v:t.st[id]||"",e:t.i});render();break}
 }
});
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.id==="pin")$('[data-act="login"]').click();if(e.key==="Enter"&&e.target.id==="ent")$('[data-act="ent"]').click()});
addEventListener("online",()=>{vider();viderPhotos();viderDonnees();viderPointages();charger()});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&S.jeton){vider();viderPhotos();viderDonnees();viderPointages();charger()}});
setInterval(()=>{if(document.visibilityState==="visible"&&S.jeton&&!CT())charger()},120000);
render();if(S.jeton){vider().then(charger);viderPhotos();viderDonnees();viderPointages()}else S.charge=true;
