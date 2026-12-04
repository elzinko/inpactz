/* Import de fiches en deux temps.
   1. Le téléphone envoie les photos et PDF (allégés) dans le stockage, et la tournée est créée tout de suite : quelques secondes.
   2. N'importe quel Itinerez ouvert de l'entreprise (ordinateur du bureau, ou le téléphone revenu sur la page) prend les fichiers
      un par un dans la file (import_fichiers), les lit (OCR dans le navigateur) et remplit la tournée.
   Sans la file en base (script 0011 pas encore passé), tout se fait sur l'appareil comme avant (lireFichiers). */
let FILE_OK=null,LECTURE=false;
async function fileDispo(){if(FILE_OK!==null)return FILE_OK;
 try{const {error}=await sb.from("import_fichiers").select("id").limit(1);FILE_OK=!error}catch(e){FILE_OK=false}return FILE_OK}
const rafraichir=()=>{if(!S.panel)render()};

/** Photo redimensionnée (2600 px au plus, JPEG) pour un envoi rapide ; PDF et formats non décodables envoyés tels quels. */
async function allegerFichier(f){const nom=f.name||"photo";
 if(/pdf$/i.test(f.type)||/\.pdf$/i.test(nom))return{blob:f,type:"application/pdf",ext:"pdf"};
 if(/heic|heif/i.test(f.type)||/\.hei[cf]$/i.test(nom))throw new Error("format HEIC : réglez l'appareil photo en « Le plus compatible » (JPEG)");
 try{const url=URL.createObjectURL(f);try{
   const img=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ko(new Error("image illisible"));i.src=url});
   const sc=Math.min(1,2600/Math.max(img.naturalWidth,img.naturalHeight)),cv=document.createElement("canvas");
   cv.width=Math.round(img.naturalWidth*sc);cv.height=Math.round(img.naturalHeight*sc);cv.getContext("2d").drawImage(img,0,0,cv.width,cv.height);
   const b=await new Promise(ok=>cv.toBlob(ok,"image/jpeg",.9));if(b&&b.size<f.size)return{blob:b,type:"image/jpeg",ext:"jpg"}}finally{URL.revokeObjectURL(url)}}catch(e){}
 const ext=(/\.(\w+)$/.exec(nom)||[,"jpg"])[1].toLowerCase();return{blob:f,type:f.type||"image/jpeg",ext}}

/** Depuis l'écran d'une tournée : envoie les fichiers, crée la tournée tout de suite, puis lance la lecture. */
async function envoyerPourTour(files){files=[...files];const N=files.length,d=S.td;
 // Sans réseau (ou sans la file en base) : lecture sur cet appareil, envoi des fiches au retour du réseau.
 if(!d||horsLigne()||!(await fileDispo()))return lireFichiers(files,true);
 Suivi.evenement("import_envoi",{fichiers:N,pdf:files.filter(f=>/pdf/i.test(f.type)).length});
 const ch=S.charge={total:N,k:0,nom:"",etape:"Préparation",sous:0};
 const maj=(etape,sous)=>{if(etape)ch.etape=etape;if(sous!=null)ch.sous=sous;rafraichir()};
 const veille=await garderEveille();
 const tour=tourPourImport(d),etat=(e,x)=>({etat:e,fait:0,total:N,maj:new Date().toISOString(),...x});
 tour.ids=F.filter(f=>d.sel.has(f.id)).map(f=>f.id);tour.dech=d.dech;tour.imp=etat("envoi");
 try{await sauver("tournees",tour)}catch(e){S.charge=null;veille();toast(messageErreur(e),4500);rafraichir();return}
 let envoyes=0;const restants=[];
 for(const [k,f] of files.entries()){if(horsLigne()){restants.push(f);continue}ch.k=k;ch.nom=f.name||"photo";maj("Préparation de l'envoi",.1);
  try{const {blob,type,ext}=await allegerFichier(f);maj("Envoi",.4);
   const chemin=`${EID()}/${tour.id}/${uid()}.${ext}`;
   const {error}=await sb.storage.from("imports").upload(chemin,blob,{contentType:type,upsert:false});if(error)throw error;
   const {error:e2}=await sb.from("import_fichiers").insert({entreprise_id:EID(),tournee_id:tour.id,chemin,nom:ch.nom,type});if(e2)throw e2;envoyes++}
  catch(e){if(erreurReseau(e))restants.push(f);else toast(`« ${ch.nom} » non envoyé : ${messageErreur(e)}`,4500)}
  ch.k=k+1;maj("Envoyé",0)}
 // La lecture a pu commencer ailleurs pendant l'envoi : on ne remet l'état « en attente » que si rien n'est encore lu.
 const {data:fs}=await sb.from("import_fichiers").select("id,etat").eq("tournee_id",tour.id);
 if(envoyes&&fs&&fs.length&&fs.every(x=>x.etat==="attente")){tour.imp=etat("attente",{total:fs.length,etape:"Lecture en attente"});await sauver("tournees",tour).catch(()=>{})}
 else if(!envoyes&&!restants.length){tour.imp=null;await sauver("tournees",tour).catch(()=>{})}
 S.charge=null;veille();
 // Réseau perdu en route : les fichiers pas encore envoyés sont lus ici.
 if(restants.length){toast(`Réseau perdu : ${restants.length} fichier${restants.length>1?"s":""} lu${restants.length>1?"s":""} sur cet appareil.`,4500);await lireFichiers(restants,true);lireFile();return}
 if(envoyes)toast(`${envoyes} fichier${envoyes>1?"s":""} envoyé${envoyes>1?"s":""}. La lecture commence ici, et continue sur un autre Itinerez ouvert si vous quittez la page.`,6000);
 rafraichir();lireFile()}

/** Lit les fichiers en attente de l'entreprise, un par un, tant qu'il y en a. */
async function lireFile(){if(LECTURE||!COMPTE||!COMPTE.acces||S.charge||horsLigne()||!(await fileDispo()))return;LECTURE=true;let veille=()=>{},n=0;
 try{const idx=parTel(),bilan={neuves:0,connues:0,ko:0,vides:0};
  for(;;){const {data:f,error}=await sb.rpc("prendre_fichier",{p_entreprise:EID()});if(error||!f||!f.id)break;
   if(!n++)veille=await garderEveille();
   const t=f.tournee_id&&T(f.tournee_id);if(t)t.imp={...(t.imp||{}),etat:"lecture",maj:new Date().toISOString()};
   const ch=S.charge={total:1,k:0,nom:f.nom,etape:"Téléchargement",sous:0,titre:`Lecture de « ${f.nom} »${t?` pour « ${tName(t)} »`:""}`};
   const maj=(etape,sous)=>{if(etape)ch.etape=etape;if(sous!=null)ch.sous=Math.max(0,Math.min(1,sous));rafraichir()};rafraichir();
   let ids=[],err="";
   try{const {data:blob,error:e1}=await sb.storage.from("imports").download(f.chemin);if(e1)throw e1;
    const lus=await lireDocument(blob,f.nom,maj);ids=(await enregistrerLus(lus,idx,bilan,maj,t&&t.type)).map(x=>x.id)}
   catch(e){err=messageErreur(e)||"lecture impossible";toast(`« ${f.nom} » : ${err}`,4500)}
   await sb.rpc("fichier_lu",{p_fichier:f.id,p_fiches:ids,p_erreur:err});
   sb.storage.from("imports").remove([f.chemin]).catch(()=>{});
   if(t)ids.forEach(i=>{if(!t.ids.includes(i))t.ids.push(i)});
   if(S.td&&S.td.id===f.tournee_id&&ids.length){ids.forEach(i=>S.td.sel.add(i));if(S.td.dechAuto)S.td.dech=proposeDech([...S.td.sel],S.td.date);recalculer()}}
  S.charge=null;if(n){await recharger();if(bilanTexte(bilan))toast(bilanTexte(bilan)+".",5000)}}
 finally{S.charge=null;LECTURE=false;veille();if(n)rafraichir()}}

/* ---------- retour du réseau : envoi de ce qui attend sur l'appareil ---------- */
const placerPourSync=async f=>{await placerFiche(f,true);if(aPos(f)&&!f.dech)f.dech=nearestDech(f)};
async function envoyerAttente(manuel){if(S.charge||horsLigne()||!enAttente())return;
 try{const n=await synchroniser(placerPourSync);if(n){await recharger();toast(`Données envoyées (${n} élément${n>1?"s":""}).`,4000);
   if(S.td){const t=T(S.td.id);if(t)t.ids.forEach(i=>S.td.sel.add(i));recalculer()}rafraichir()}}
 catch(e){if(manuel)toast(messageErreur(e),4500);console.error(e)}}
const auRetour=async()=>{await envoyerAttente();if(!S.panel)lireFile()};
addEventListener("online",()=>{rafraichir();auRetour()});
addEventListener("offline",()=>rafraichir());
// Toutes les 30 s (et tout de suite au chargement) : données en attente à envoyer, fichiers envoyés par un autre appareil à lire.
setTimeout(auRetour,3000);
setInterval(()=>{if(document.visibilityState==="visible"&&!S.panel)auRetour()},30000);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&!S.panel)auRetour()});
