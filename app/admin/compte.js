/* Compte : création ou rattachement de l'entreprise, dépôt, véhicule, abonnement, installation, démarrage. */
let INSTALL=null;addEventListener("beforeinstallprompt",e=>{e.preventDefault();INSTALL=e;if(S.view==="compte")render()});
const lienChauffeur=()=>location.origin+"/chauffeur/";

function accueil(){
 return `<div class="head"><div><h2>Bienvenue</h2><p class="lead small">Connecté avec ${esc(S.email||"votre compte")}. Il reste à créer votre entreprise, ou à rejoindre celle qui vous a invité.</p></div></div>
 <div class="imp">
  <div class="card"><h3>Créer mon entreprise</h3>
   <label class="f">Nom de l'entreprise<input type="text" id="o-nom" autocomplete="organization" placeholder="ex. Collecte Seine et Loing"></label>
   <label class="f">Adresse du dépôt (départ et retour des camions)<input type="text" id="o-depot" autocomplete="street-address" placeholder="N°, rue, code postal, commune"></label>
   <p class="small muted">Gratuit pour ${CONFIG.chauffeursGratuits} chauffeur. ${CONFIG.essaiJours} jours d'essai de l'abonnement (jusqu'à ${CONFIG.chauffeursMax} chauffeurs), sans carte bancaire.</p>
   <button class="btn pri" data-act="oCreer" ${S.busy?"disabled":""}>Créer mon entreprise</button></div>
  <div class="card"><h3>J'ai un code d'accès</h3>
   <label class="f">Code reçu<input type="text" id="o-code" class="mono" autocomplete="off" placeholder="ex. INV-1A2B3C4D" style="text-transform:uppercase"></label>
   <p class="small muted">Pour rejoindre une entreprise déjà inscrite, ou un accès offert.</p>
   <button class="btn" data-act="oCode" ${S.busy?"disabled":""}>Rejoindre</button></div>
 </div>
 <div class="row"><button class="btn ghost" data-act="logout">${I.out}Se déconnecter</button></div>`}

/** Abonnement, essai ou accès offert (sinon formule gratuite). */
const estPro=()=>COMPTE.pro!==undefined?!!COMPTE.pro:!!COMPTE.acces;
const limiteChauffeurs=()=>COMPTE.limite_chauffeurs||(estPro()?CONFIG.chauffeursMax:CONFIG.chauffeursGratuits);

function bandeau(){const a=COMPTE.abonnement,e=Facturation.etat(a,estPro());
 if(!COMPTE.acces)return `<div class="card warnc"><h3>${I.warn}${esc(e.titre)}</h3><p class="small">${esc(e.detail)}</p><div class="row"><button class="btn pri sm" data-act="sAbonner">S'abonner : ${esc(CONFIG.prix)} par mois</button><button class="btn ghost sm" data-nav="compte">Voir le compte</button></div></div>`;
 if(a&&a.statut==="essai"&&a.offre==="essai"&&S.view!=="compte"){const j=Math.ceil((new Date(a.fin_essai)-Date.now())/864e5);
  if(j<=5)return `<div class="bulk"><b>Essai de l'abonnement : ${j} jour${j>1?"s":""} restant${j>1?"s":""}. Ensuite, formule gratuite à ${CONFIG.chauffeursGratuits} chauffeur.</b><button class="btn sm" data-act="sAbonner">S'abonner</button></div>`}
 return ""}

function compte(){const e=COMPTE.entreprise,a=COMPTE.abonnement,st=Facturation.etat(a,estPro()),v={...{type:"utilitaire",hauteur:3.4,largeur:2.2,longueur:7,poids:3.5},...(e.vehicule||{})};
 const fl=(id,l,val,t="text",x="")=>`<label class="f">${l}<input type="${t}" id="${id}" value="${esc(val)}" ${x}></label>`;
 return `<div class="head"><div><h2>Compte</h2><p class="lead small">${esc(e.nom)} · connecté avec ${esc(S.email||"")}</p></div><button class="btn ghost" data-act="logout">${I.out}Se déconnecter</button></div>
 <div class="tgrid"><div style="display:flex;flex-direction:column;gap:14px;min-width:0">
 <div class="card"><h3>Abonnement</h3>
  <div class="between"><b style="font:700 1.3rem var(--f-display);text-transform:uppercase">${esc(st.titre)}</b><span class="chip ${st.cls}">${a?esc(a.offre==="offert"?"Offert":a.offre==="pro"?"Pro":"Essai"):"—"}</span></div>
  <p class="small muted">${esc(st.detail)}</p>
  ${boutonsAbonnement(a)}
 </div>
 <div class="card"><h3>Entreprise</h3>${fl("a-nom","Nom",e.nom)}
  <div class="infos" style="background:var(--surface2);border-radius:8px;padding:10px 12px"><span class="small muted">Code entreprise pour les chauffeurs</span><br><b class="mono" style="font-size:1.3rem">${esc(e.code)}</b></div>
  <p class="small">Appli chauffeur : <a href="${esc(lienChauffeur())}" target="_blank" rel="noopener">${esc(lienChauffeur())}</a></p>
  <div class="row"><button class="btn sm" data-act="copierLien">${I.copy}Copier le message pour un chauffeur</button></div></div>
 <div class="card"><h3>Dépôt</h3><p class="small muted">Les tournées partent du dépôt et y reviennent.</p>
  ${fl("a-depot","Adresse",e.depot_adresse||"","text",'autocomplete="street-address"')}
  ${aPos(DEPOT)?`<div class="map" style="height:170px">${(()=>{const tmp={id:"__depot",nom:"Dépôt",prenom:"",lat:DEPOT.lat,lon:DEPOT.lon,adr:e.depot_adresse,ville:""};F.push(tmp);const h=mapSVG([tmp.id],{h:170,route:false,labels:false,focus:true});F.pop();return h})()}</div><span class="small muted mono">Position : ${(+DEPOT.lat).toFixed(5)}, ${(+DEPOT.lon).toFixed(5)}</span>`:`<span class="small" style="color:var(--warn)">Position inconnue : indiquez l'adresse et enregistrez.</span>`}
  <details class="small"><summary>Corriger la position à la main</summary><div class="grid2" style="margin-top:8px">${fl("a-lat","Latitude",DEPOT.lat??"","text",'inputmode="decimal"')}${fl("a-lon","Longitude",DEPOT.lon??"","text",'inputmode="decimal"')}</div></details>
 </div>
 </div><div style="display:flex;flex-direction:column;gap:14px;min-width:0">
 <div class="card"><h3>Gabarit des camions pour les itinéraires</h3><p class="small muted">Sert à éviter les ponts bas et les rues interdites. Utilitaire : jusqu'à 3,5 t.</p>
  <label class="f">Type<select id="v-type"><option value="utilitaire" ${v.type!=="poids_lourd"?"selected":""}>Utilitaire (≤ 3,5 t)</option><option value="poids_lourd" ${v.type==="poids_lourd"?"selected":""}>Poids lourd</option></select></label>
  <div class="grid2">${fl("v-hauteur","Hauteur (m)",v.hauteur,"text",'inputmode="decimal"')}${fl("v-largeur","Largeur (m)",v.largeur,"text",'inputmode="decimal"')}${fl("v-longueur","Longueur (m)",v.longueur,"text",'inputmode="decimal"')}${fl("v-poids","Poids total (t)",v.poids,"text",'inputmode="decimal"')}</div></div>
 <div class="card"><h3>Administrateurs</h3><p class="small">${COMPTE.membres} compte${COMPTE.membres>1?"s":""} administrateur${COMPTE.membres>1?"s":""}.</p>
  ${S.invite?`<p class="note">Code d'invitation, valable 7 jours et une seule fois : <b class="mono">${esc(S.invite)}</b>. La personne crée son compte puis choisit « J'ai un code d'accès ».</p>`:""}
  <button class="btn sm" style="align-self:flex-start" data-act="inviter">${I.plus}Inviter un administrateur</button></div>
 <div class="card"><h3>Vos données</h3><p class="small muted">Vous pouvez récupérer toutes les données de l'entreprise à tout moment, même sans abonnement. Sans accès depuis 6 mois, elles sont effacées automatiquement.</p>
  <div class="row"><button class="btn sm" data-act="exportXlsx">${I.dl}Exporter (Excel)</button><button class="btn sm" data-act="exportJson">Exporter (JSON)</button></div>
  <p class="small"><a href="/confidentialite.html" target="_blank" rel="noopener">Politique de confidentialité</a> · <a href="#" data-cookies>Cookies : gérer mes choix</a></p>
  <details class="small" id="zone-suppr"><summary style="color:var(--bad)">${COMPTE.role==="proprietaire"?"Supprimer l'entreprise et toutes ses données":"Supprimer mon compte"}</summary>
   ${COMPTE.role==="proprietaire"?`<p>L'abonnement s'arrête tout de suite, puis l'entreprise, ses fiches, tournées, chauffeurs, équipiers, camions et déchetteries sont effacés définitivement, ainsi que votre compte. Exportez d'abord ce que vous voulez garder.</p>
   <label class="f">Pour confirmer, tapez le nom de l'entreprise : <b>${esc(e.nom)}</b><input type="text" id="del-nom" autocomplete="off"></label>
   <button class="btn sm" style="color:var(--bad);border-color:var(--bad)" data-act="supprimerEntreprise" ${S.busy?"disabled":""}>Supprimer définitivement</button>`
   :`<p>Votre compte administrateur est effacé. Les données de l'entreprise restent en place pour les autres administrateurs.</p>
   <button class="btn sm" style="color:var(--bad);border-color:var(--bad)" data-act="supprimerMoi" ${S.busy?"disabled":""}>Supprimer mon compte</button>`}
  </details></div>
 <div class="card"><h3>Sur le téléphone</h3><p class="small">L'appli s'installe comme un raccourci sur l'écran d'accueil, sans passer par un store.</p>
  ${INSTALL?`<button class="btn" style="align-self:flex-start" data-act="installer">${I.upload}Installer l'appli</button>`:`<p class="small muted">Android (Chrome) : menu ⋮ puis « Ajouter à l'écran d'accueil ». iPhone (Safari) : bouton Partager puis « Sur l'écran d'accueil ».</p>`}</div>
 </div></div>
 <div class="sticky-actions"><span class="grow"></span><button class="btn pri" data-act="saveCompte" ${S.busy?"disabled":""}>Enregistrer</button></div>`}

/** Boutons de l'abonnement : s'abonner, résilier, reprendre, paiement et factures. */
function boutonsAbonnement(a){if(!a||a.offre==="offert")return"";
 const stripe=a.fournisseur==="stripe"&&a.ref_abonnement,srv=CONFIG.fonctions&&stripe,b=[];
 if(a.statut==="essai"||(a.statut==="annule"&&!estPro())||!stripe)b.push(`<button class="btn pri" data-act="sAbonner">S'abonner : ${esc(CONFIG.prix)} par mois</button>`);
 else{
  if(a.statut==="actif")b.push(srv?`<button class="btn" data-act="resilier">Résilier l'abonnement</button>`:"");
  if(a.statut==="annule"&&estPro())b.push(srv?`<button class="btn pri" data-act="reprendre">Reprendre l'abonnement</button>`:"");
  b.push(srv?`<button class="btn ${a.statut==="impaye"?"pri":""}" data-act="portail">${a.statut==="impaye"?"Mettre à jour le paiement":"Paiement et factures"}</button>`
   :CONFIG.paiement.lienGestion?`<button class="btn" data-act="gerer">Gérer ou résilier l'abonnement</button>`:"")}
 const note=a.statut==="actif"&&stripe?`<p class="small muted">Sans engagement : la résiliation prend effet à la fin du mois payé, sans frais. Vos données restent exportables.</p>`:"";
 return `<div class="row">${b.join("")}</div>${note}`}

function telecharger(nom,contenu,type){const u=URL.createObjectURL(contenu instanceof Blob?contenu:new Blob([contenu],{type}));
 const l=document.createElement("a");l.href=u;l.download=nom;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
const nomFichier=ext=>`${(COMPTE.entreprise.nom||"export").replace(/[^\p{L}\p{N}]+/gu,"-")}-${dateLocale()}.${ext}`;
async function exporterXlsx(){await chargerScript("/vendor/xlsx/xlsx.full.min.js");const d=exportDonnees(),wb=XLSX.utils.book_new();
 const fe=x=>({...x,equipiers:(x.equipiers||[]).map(id=>(EQ.find(q=>q.id===id)||{}).nom||id).join(", "),arrets:(x.arrets||[]).length,statuts:JSON.stringify(x.statuts||{})});
 const feuilles={Fiches:d.fiches.map(({cree,...f})=>({...f,cree})),Chauffeurs:d.chauffeurs,"Équipiers":d.equipiers,Camions:d.camions,"Déchetteries":d.dechetteries,
  "Tournées":d.tournees.map(t=>({...fe(t),chauffeur:(CH.find(c=>c.id===t.chauffeur)||{}).nom||"",camion:(CAM.find(c=>c.id===t.camion)||{}).nom||"",dechetterie:(DECH.find(x=>x.id===t.dechetterie)||{}).nom||""})),
  Entreprise:[{...d.entreprise,vehicule:JSON.stringify(d.entreprise.vehicule||{}),offre:d.abonnement&&d.abonnement.offre,statut:d.abonnement&&d.abonnement.statut}]};
 for(const [n,rows] of Object.entries(feuilles))XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows.length?rows:[{}]),n);
 telecharger(nomFichier("xlsx"),new Blob([XLSX.write(wb,{type:"array",bookType:"xlsx"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}))}

const num=id=>{const x=parseFloat(String($("#"+id)?.value||"").replace(",","."));return Number.isFinite(x)?x:null};
async function actionCompte(a,el){
 switch(a){
  case "logout":Suivi.oublier();await sb.auth.signOut();location.replace("/connexion.html");return true;
  case "exportJson":telecharger(nomFichier("json"),JSON.stringify(exportDonnees(),null,1),"application/json");Suivi.evenement("donnees_exportees",{format:"json"});return true;
  case "exportXlsx":try{await exporterXlsx();Suivi.evenement("donnees_exportees",{format:"xlsx"})}catch(e){toast(messageErreur(e),4500)}return true;
  case "resilier":{if(!deuxFois("resil","Touchez encore « Résilier » pour confirmer. L'accès reste ouvert jusqu'à la fin du mois payé."))return true;
   S.busy=true;render();try{const r=await actionServeur("resilier");await chargerCompte();Suivi.evenement("abonnement_resilie");
    toast(r&&r.fin_periode?`Abonnement résilié. Accès jusqu'au ${new Date(r.fin_periode).toLocaleDateString("fr-FR")}.`:"Abonnement résilié.",5000)}catch(e){toast(messageErreur(e),5000)}finally{S.busy=false;render()}return true}
  case "reprendre":S.busy=true;render();try{await actionServeur("reprendre");await chargerCompte();Suivi.evenement("abonnement_repris");toast("Abonnement repris. Merci !")}catch(e){toast(messageErreur(e),5000)}finally{S.busy=false;render()}return true;
  case "portail":{const w=window.open("about:blank","_blank");try{const r=await actionServeur("portail",{retour:location.origin+"/admin/"});if(w)w.location=r.url;else location.href=r.url}catch(e){if(w)w.close();toast(messageErreur(e),5000)}return true}
  case "supprimerEntreprise":{const v=($("#del-nom")||{}).value||"";if(v.trim().toLowerCase()!==COMPTE.entreprise.nom.trim().toLowerCase()){toast("Tapez exactement le nom de l'entreprise pour confirmer.",4000);return true}
   if(!deuxFois("delEnt","Dernière confirmation : touchez encore « Supprimer définitivement »."))return true;
   S.busy=true;render();try{await actionServeur("supprimer_entreprise",{confirmation:v});Suivi.evenement("entreprise_supprimee");Suivi.oublier();await sb.auth.signOut().catch(()=>{});location.replace("/?compte=supprime")}catch(e){S.busy=false;render();toast(messageErreur(e),5000)}return true}
  case "supprimerMoi":{if(!deuxFois("delMoi","Touchez encore « Supprimer mon compte » pour confirmer."))return true;
   S.busy=true;render();try{await actionServeur("supprimer_moi");Suivi.oublier();await sb.auth.signOut().catch(()=>{});location.replace("/?compte=supprime")}catch(e){S.busy=false;render();toast(messageErreur(e),5000)}return true}
  case "oCreer":{const nom=$("#o-nom").value.trim(),adr=$("#o-depot").value.trim();if(!nom){toast("Indiquez le nom de l'entreprise.");return true}
   S.busy=true;render();try{let p=null;if(adr){try{p=await geocoder(adr)}catch(e){}}
    const {error}=await sb.rpc("creer_entreprise",{p_nom:nom,p_depot_adresse:adr,p_lat:p?p.lat:null,p_lon:p?p.lon:null});if(error)throw error;
    await recharger();Suivi.identifier(S.uid,EID(),"essai");Suivi.evenement("entreprise_creee");S.view=aPos(DEPOT)?"planning":"compte";toast("Entreprise créée. Bon essai !")}catch(e){toast(messageErreur(e),4500)}finally{S.busy=false;render()}return true}
  case "oCode":{const c=$("#o-code").value.trim();if(!c){toast("Indiquez le code.");return true}
   S.busy=true;render();try{const {error}=await sb.rpc("utiliser_code_acces",{p_code:c});if(error)throw error;await recharger();S.view="planning";toast(`Bienvenue chez ${COMPTE.entreprise.nom}`)}catch(e){toast(messageErreur(e),4500)}finally{S.busy=false;render()}return true}
  case "sAbonner":Suivi.evenement("abonnement_clic",{statut:COMPTE.abonnement&&COMPTE.abonnement.statut});if(!Facturation.sAbonner(EID(),S.email))toast("Le paiement en ligne arrive très bientôt. En attendant, votre accès reste ouvert.",5000);return true;
  case "gerer":Facturation.gerer();return true;
  case "installer":if(INSTALL){INSTALL.prompt();INSTALL=null;render()}return true;
  case "copierLien":{const t=`Appli chauffeur ${CONFIG.marque} : ${lienChauffeur()}\nCode entreprise : ${COMPTE.entreprise.code}\nTon code personnel te sera donné par le bureau.`;
   try{await navigator.clipboard.writeText(t);toast("Message copié")}catch(e){prompt("Message à envoyer au chauffeur :",t)}return true}
  case "inviter":{const {data,error}=await sb.rpc("inviter_admin",{p_entreprise:EID()});if(error)toast(messageErreur(error));else{S.invite=data;render()}return true}
  case "saveCompte":{const nom=$("#a-nom").value.trim(),adr=$("#a-depot").value.trim(),e=COMPTE.entreprise;if(!nom){toast("Indiquez un nom.");return true}
   const v={nom:"Camion",type:$("#v-type").value,hauteur:num("v-hauteur")||3.4,largeur:num("v-largeur")||2.2,longueur:num("v-longueur")||7,poids:num("v-poids")||3.5};
   let lat=num("a-lat"),lon=num("a-lon");const latChange=lat!==DEPOT.lat||lon!==DEPOT.lon;
   S.busy=true;render();try{
    if(adr!==(e.depot_adresse||"")&&!latChange){const p=adr?await geocoder(adr).catch(()=>null):null;lat=p?p.lat:null;lon=p?p.lon:null;if(adr&&!p)toast("Adresse du dépôt introuvable : corrigez-la ou indiquez la position.",4500)}
    await sauverEntreprise({nom,depot_adresse:adr,depot_lat:lat,depot_lon:lon,vehicule:v});DEPOT={lat,lon,adr:adr||"Dépôt"};toast("Compte enregistré")}
   catch(err){toast(messageErreur(err),4500)}finally{S.busy=false;render()}return true}
 }
 return false}

/* ---------- démarrage ---------- */
(async()=>{
 if(!sb){$("#main").innerHTML=`<div class="empty">Service pas encore configuré (lib/config.js).</div>`;return}
 const {data:{session}}=await sb.auth.getSession();
 if(!session){location.replace("/connexion.html?suite="+encodeURIComponent(location.pathname));return}
 S.email=session.user.email;S.uid=session.user.id;
 $("#main").innerHTML=`<div class="empty">Chargement…</div>`;
 try{await chargerCompte();if(COMPTE)await chargerTout()}catch(e){$("#main").innerHTML=`<div class="empty">Impossible de charger les données : ${esc(messageErreur(e))}. <button class="btn sm" onclick="location.reload()">Réessayer</button></div>`;return}
 Suivi.identifier(S.uid,COMPTE?EID():null,COMPTE&&COMPTE.abonnement?COMPTE.abonnement.offre:null);
 if(COMPTE&&!aPos(DEPOT))S.view="compte";
 render();
 sb.auth.onAuthStateChange(ev=>{if(ev==="SIGNED_OUT")location.replace("/connexion.html")});
})();
