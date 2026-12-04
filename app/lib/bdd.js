/* Accès aux données (Supabase). Les objets gardent les noms de champs de l'interface. */
const sb=CONFIG.supabaseUrl&&typeof supabase!=="undefined"?supabase.createClient(CONFIG.supabaseUrl,CONFIG.supabaseCle,{auth:{persistSession:true,autoRefreshToken:true}}):null;
let COMPTE=null; // { entreprise, role, abonnement, acces }
const EID=()=>COMPTE&&COMPTE.entreprise.id;

const versTour=r=>({id:r.id,nom:"",date:r.date||"",ch:r.chauffeur_id||"",cam:r.camion_id||"",eq:r.equipiers||[],dech:r.dechetterie_id||"",ids:r.arrets||[],
 envoyee:!!r.envoyee,prog:r.prog||"",st:r.statuts||{},i:r.etape||0,trace:r.trace||[],maj:r.maj_le,imp:r.import||null,
 type:r.type_id||"",depart:r.depart||"",gain:r.gain_km??null,modele:r.modele||"",parti:r.parti_le||null,rentre:r.rentre_le||null,kmDep:r.km_depart??null,kmRet:r.km_retour??null,motifs:r.motifs||{},remarque:r.remarque||"",saisies:r.saisies||{}});
const depuisTour=t=>({id:t.id,entreprise_id:EID(),date:t.date||null,chauffeur_id:t.ch||null,camion_id:t.cam||null,equipiers:t.eq||[],dechetterie_id:t.dech||null,
 arrets:t.ids,envoyee:!!t.envoyee,prog:t.prog||"",statuts:t.st||{},etape:t.i||0,trace:t.trace||[],...(t.imp!==undefined?{import:t.imp}:{}),
 type_id:t.type||null,depart:t.depart||"",modele:t.modele||"",...(t.gain!==undefined?{gain_km:t.gain}:{})});
const CHAMPS={
 fiches:["id","nom","prenom","tel","email","adr","cp","ville","infos","notes","dech","lat","lon","cree","type_id","donnees"],
 types_intervention:["id","nom","descr","couleur","duree","archive","ordre","champs"],
 chauffeurs:["id","nom","tel","code"],equipiers:["id","nom","tel"],
 dechetteries:["id","nom","adr","cp","ville","tel","horaires","infos","lat","lon"]
};
function ligne(table,o){if(table==="tournees")return depuisTour(o);if(table==="camions"){const k={id:o.id,entreprise_id:EID(),nom:o.nom,descr:o.desc||"",immat:o.immat||""};if(o.veh!==undefined)k.vehicule=o.veh;return k}
 const r={entreprise_id:EID()};CHAMPS[table].forEach(k=>{if(o[k]!==undefined)r[k]=o[k]===""&&(k==="dech"||k==="lat"||k==="lon"||k==="type_id")?null:o[k]});return r}

/* ---------- hors connexion ----------
   Les dernières données chargées sont gardées sur l'appareil (ouverture sans réseau).
   Hors connexion, les fiches et tournées enregistrées attendent sur l'appareil et partent au retour du réseau (synchroniser). */
const ERR_RESEAU=/failed to fetch|networkerror|network request|load failed|fetcherror|internet/i;
const horsLigne=()=>typeof navigator!=="undefined"&&navigator.onLine===false;
const erreurReseau=e=>horsLigne()||ERR_RESEAU.test((e&&(e.message||e.error_description))||String(e||""));
let HORS_CACHE=false;
function memoriser(){try{localStorage.setItem("itz-cache",JSON.stringify({COMPTE,F,CH,EQ,CAM,DECH,TOURS:TOURS.map(t=>({...t,trace:[]})),MODELES,TYPES,PREUVES,le:Date.now()}))}catch(e){}}
function restaurer(){try{const c=JSON.parse(localStorage.getItem("itz-cache")||"null");if(!c||!c.COMPTE)return false;
 COMPTE=c.COMPTE;F=c.F||[];CH=c.CH||[];EQ=c.EQ||[];CAM=c.CAM||[];DECH=c.DECH||[];TOURS=c.TOURS||[];TYPES=c.TYPES||[];PREUVES=c.PREUVES||[];MODELES=c.MODELES||[];
 const e=COMPTE.entreprise;DEPOT={lat:e.depot_lat,lon:e.depot_lon,adr:e.depot_adresse||"Dépôt"};appliquerAttente();HORS_CACHE=true;return true}catch(e){return false}}
const TABLES_ATTENTE=["fiches","tournees"];
const lireAtt=()=>{try{const a=JSON.parse(localStorage.getItem("itz-attente")||"null");if(a&&a.fiches&&a.tournees)return a}catch(e){}return{fiches:{},tournees:{}}};
function mettreEnAttente(table,os){const a=lireAtt();os.forEach(o=>a[table][o.id]=JSON.parse(JSON.stringify(o)));
 try{localStorage.setItem("itz-attente",JSON.stringify(a))}catch(e){throw new Error("Mémoire du téléphone pleine : reconnectez-vous pour envoyer les données en attente.")}}
const enAttente=()=>{const a=lireAtt();return Object.keys(a.fiches).length+Object.keys(a.tournees).length};
/** Remet par-dessus les données chargées ce qui attend encore d'être envoyé. */
function appliquerAttente(){const a=lireAtt();
 Object.values(a.fiches).forEach(o=>{const i=F.findIndex(x=>x.id===o.id);if(i>=0)F[i]=o;else F.unshift(o)});
 Object.values(a.tournees).forEach(o=>{const L=o.modele?MODELES:TOURS,i=L.findIndex(x=>x.id===o.id);if(i>=0)L[i]=o;else L.push(o)})}
/** Envoie ce qui attend sur l'appareil. placer(fiche) complète la position des fiches lues hors connexion. Renvoie le nombre d'éléments envoyés. */
let SYNC=false;
async function synchroniser(placer){if(SYNC||horsLigne()||!sb||!enAttente())return 0;SYNC=true;
 try{const a=lireAtt(),avant=JSON.stringify(a),fs=Object.values(a.fiches),ts=Object.values(a.tournees);
  if(placer)for(const f of fs){if(!aPos(f)&&(f.adr||f.ville)){await placer(f);const l=F.find(x=>x.id===f.id);if(l)Object.assign(l,{lat:f.lat,lon:f.lon,cp:f.cp,ville:f.ville,dech:f.dech})}}
  if(fs.length){const {error}=await upsertSouple("fiches",fs.map(o=>ligne("fiches",o)));if(error)throw error}
  for(const t of ts){const {error}=await upsertSouple("tournees",ligne("tournees",t));if(error)throw error}
  // Ne retire que ce qui a été envoyé tel quel : une modification faite pendant l'envoi reste en attente.
  const b=lireAtt(),a0=JSON.parse(avant);
  for(const k of TABLES_ATTENTE)Object.keys(a0[k]).forEach(id=>{if(JSON.stringify(b[k][id])===JSON.stringify(a0[k][id]))delete b[k][id]});
  localStorage.setItem("itz-attente",JSON.stringify(b));return fs.length+ts.length}
 finally{SYNC=false}}

function messageErreur(e){const m=(e&&(e.message||e.error_description))||String(e);
 if(/row-level security|permission denied|42501/i.test(m))return"Action refusée : vérifiez votre abonnement.";
 if(/Failed to fetch|NetworkError|network/i.test(m))return"Pas de connexion Internet. Réessayez.";return m}

async function chargerCompte(){let r;try{r=await sb.rpc("mon_compte")}catch(e){r={error:e}}
 if(r.error){if(erreurReseau(r.error)&&restaurer())return COMPTE;throw r.error}
 const data=r.data;COMPTE=data;HORS_CACHE=false;
 if(data){const e=data.entreprise;DEPOT={lat:e.depot_lat,lon:e.depot_lon,adr:e.depot_adresse||"Dépôt"}}return data}
async function chargerTout(){if(HORS_CACHE)return;
 const q=t=>sb.from(t).select("*").eq("entreprise_id",EID());
 let rs;try{rs=await Promise.all([q("fiches").order("cree",{ascending:false}),q("chauffeurs").order("nom"),q("equipiers").order("nom"),q("camions").order("nom"),q("dechetteries").order("nom"),q("tournees")])}catch(e){rs=[{error:e}]}
 const ko=rs.find(r=>r.error);if(ko){if(erreurReseau(ko.error)&&restaurer())return;throw ko.error}
 const [f,c,e,k,d,t]=rs;
 // Tables ajoutées par la mise à jour 0012 : absentes tant que le script n'est pas passé.
 const [y,p]=await Promise.all([q("types_intervention").order("ordre").order("nom"),sb.from("preuves").select("id,tournee_id,arret,prise_le").eq("entreprise_id",EID())].map(x=>x.then(r=>r,e=>({error:e}))));
 TYPES=y.error?[]:y.data;PREUVES=p.error?[]:p.data;BASE_0012=!y.error;
 F=f.data.map(x=>({...x,dech:x.dech||"",cree:x.cree,donnees:x.donnees||{}}));CH=c.data;EQ=e.data;CAM=k.data.map(x=>({id:x.id,nom:x.nom,desc:x.descr,immat:x.immat,veh:x.vehicule||null}));
 DECH=d.data;const tt=t.data.map(versTour);TOURS=tt.filter(x=>!x.modele);MODELES=tt.filter(x=>x.modele).sort((a,b)=>a.modele.localeCompare(b.modele,"fr"));LEGS.clear();TOURS.forEach(x=>retenirTrace(x.trace));
 appliquerAttente();memoriser();
}
/* Base pas encore à jour : une colonne récente absente (« Could not find the 'x' column ») est retirée et l'envoi refait. */
let BASE_0012=true,PREUVES=[],MODELES=[];
async function upsertSouple(table,rows){rows=[].concat(rows);let r;
 for(let n=0;n<6;n++){try{r=await sb.from(table).upsert(rows)}catch(e){return{error:e}}
  const m=r.error&&/'([a-z_]+)' column/i.exec(r.error.message||"");if(!m||!rows.some(x=>m[1] in x))return r;
  rows=rows.map(x=>{const c={...x};delete c[m[1]];return c})}
 return r}
async function sauver(table,o){const r=ligne(table,o);
 if(horsLigne()){if(TABLES_ATTENTE.includes(table)){mettreEnAttente(table,[o]);return}throw new Error("Pas de connexion Internet : cette modification sera possible au retour du réseau.")}
 // Chauffeurs : la base n'autorise à modifier que nom, tel et code (pas d'upsert, qui réécrirait aussi id et entreprise).
 if(table==="chauffeurs"){const {id,entreprise_id,...ch}=r;const {data,error}=await sb.from(table).update(ch).eq("id",id).select("id");if(error)throw error;
  if(data&&data.length)return;const {error:e2}=await sb.from(table).insert(r);if(e2)throw e2;return}
 let {error}=await upsertSouple(table,r);
 if(error&&TABLES_ATTENTE.includes(table)&&erreurReseau(error)){mettreEnAttente(table,[o]);return}
 // Base pas encore à jour (colonne camions.vehicule absente) : enregistre le camion sans son gabarit.
 if(error&&table==="camions"&&/vehicule/i.test(error.message||"")){delete r.vehicule;({error}=await sb.from(table).upsert(r));if(!error)toast("Gabarit non enregistré : la base doit être mise à jour.",5000)}
 // Base pas encore à jour (colonne tournees.import absente) : la tournée s'enregistre sans son état d'import.
 if(error&&table==="tournees"&&/import/i.test(error.message||"")&&"import" in r){delete r.import;({error}=await sb.from(table).upsert(r))}
 if(error)throw error}
async function sauverPlusieurs(table,os){if(!os.length)return;
 if(horsLigne()){if(TABLES_ATTENTE.includes(table)){mettreEnAttente(table,os);return}throw new Error("Pas de connexion Internet : cette modification sera possible au retour du réseau.")}
 for(let i=0;i<os.length;i+=500){const part=os.slice(i,i+500);let {error}=await upsertSouple(table,part.map(o=>ligne(table,o)));
  if(error&&TABLES_ATTENTE.includes(table)&&erreurReseau(error)){mettreEnAttente(table,os.slice(i));return}if(error)throw error}}
async function supprimer(table,ids){ids=[].concat(ids);if(!ids.length)return;if(horsLigne())throw new Error("Pas de connexion Internet : la suppression sera possible au retour du réseau.");const {error}=await sb.from(table).delete().in("id",ids);if(error)throw error}
async function sauverEntreprise(ch){const {error}=await sb.from("entreprises").update(ch).eq("id",EID());if(error)throw error;Object.assign(COMPTE.entreprise,ch)}

/** Actions serveur du compte (fonction Edge « compte ») : résiliation, portail, suppression. */
async function actionServeur(action,extra){
 const {data,error}=await sb.functions.invoke("compte",{body:{action,...(extra||{})}});
 if(error){let m=error.message;try{const j=await error.context.json();if(j&&j.erreur)m=j.erreur}catch(e){}
  if(/Failed to send|Failed to fetch|NetworkError|not found|404/i.test(m))m="Service momentanément indisponible. Réessayez, ou écrivez-nous"+(CONFIG.contact?" à "+CONFIG.contact:"")+".";
  throw new Error(m)}
 return data}

/** Export complet des données de l'entreprise (droit d'accès et de portabilité). */
function exportDonnees(){const e=COMPTE.entreprise;
 return{format:"itinerez/1",exporte_le:new Date().toISOString(),
  entreprise:{nom:e.nom,code:e.code,depot_adresse:e.depot_adresse,depot_lat:e.depot_lat,depot_lon:e.depot_lon,vehicule:e.vehicule,cree_le:e.cree_le},
  abonnement:COMPTE.abonnement&&{offre:COMPTE.abonnement.offre,statut:COMPTE.abonnement.statut,fin_essai:COMPTE.abonnement.fin_essai,fin_periode:COMPTE.abonnement.fin_periode},
  fiches:F,chauffeurs:CH,equipiers:EQ,camions:CAM,dechetteries:DECH,types_intervention:TYPES,
  tournees:TOURS.map(t=>({id:t.id,date:t.date||null,chauffeur:t.ch||null,camion:t.cam||null,equipiers:t.eq,dechetterie:t.dech||null,arrets:t.ids,envoyee:t.envoyee,prog:t.prog,statuts:t.st,etape:t.i,type:t.type||null,depart:t.depart||""}))}}
