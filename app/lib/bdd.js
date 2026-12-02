/* Accès aux données (Supabase). Les objets gardent les noms de champs de l'interface. */
const sb=CONFIG.supabaseUrl&&typeof supabase!=="undefined"?supabase.createClient(CONFIG.supabaseUrl,CONFIG.supabaseCle,{auth:{persistSession:true,autoRefreshToken:true}}):null;
let COMPTE=null; // { entreprise, role, abonnement, acces }
const EID=()=>COMPTE&&COMPTE.entreprise.id;

const versTour=r=>({id:r.id,nom:"",date:r.date||"",ch:r.chauffeur_id||"",cam:r.camion_id||"",eq:r.equipiers||[],dech:r.dechetterie_id||"",ids:r.arrets||[],
 envoyee:!!r.envoyee,prog:r.prog||"",st:r.statuts||{},i:r.etape||0,trace:r.trace||[],maj:r.maj_le,imp:r.import||null});
const depuisTour=t=>({id:t.id,entreprise_id:EID(),date:t.date||null,chauffeur_id:t.ch||null,camion_id:t.cam||null,equipiers:t.eq||[],dechetterie_id:t.dech||null,
 arrets:t.ids,envoyee:!!t.envoyee,prog:t.prog||"",statuts:t.st||{},etape:t.i||0,trace:t.trace||[],...(t.imp!==undefined?{import:t.imp}:{})});
const CHAMPS={
 fiches:["id","nom","prenom","tel","email","adr","cp","ville","infos","notes","dech","lat","lon","cree"],
 chauffeurs:["id","nom","tel","code"],equipiers:["id","nom","tel"],
 dechetteries:["id","nom","adr","cp","ville","tel","horaires","infos","lat","lon"]
};
function ligne(table,o){if(table==="tournees")return depuisTour(o);if(table==="camions"){const k={id:o.id,entreprise_id:EID(),nom:o.nom,descr:o.desc||"",immat:o.immat||""};if(o.veh!==undefined)k.vehicule=o.veh;return k}
 const r={entreprise_id:EID()};CHAMPS[table].forEach(k=>{if(o[k]!==undefined)r[k]=o[k]===""&&(k==="dech"||k==="lat"||k==="lon")?null:o[k]});return r}

function messageErreur(e){const m=(e&&(e.message||e.error_description))||String(e);
 if(/row-level security|permission denied|42501/i.test(m))return"Action refusée : vérifiez votre abonnement.";
 if(/Failed to fetch|NetworkError|network/i.test(m))return"Pas de connexion Internet. Réessayez.";return m}

async function chargerCompte(){const {data,error}=await sb.rpc("mon_compte");if(error)throw error;COMPTE=data;
 if(data){const e=data.entreprise;DEPOT={lat:e.depot_lat,lon:e.depot_lon,adr:e.depot_adresse||"Dépôt"}}return data}
async function chargerTout(){
 const q=t=>sb.from(t).select("*").eq("entreprise_id",EID());
 const [f,c,e,k,d,t]=await Promise.all([q("fiches").order("cree",{ascending:false}),q("chauffeurs").order("nom"),q("equipiers").order("nom"),q("camions").order("nom"),q("dechetteries").order("nom"),q("tournees")]);
 for(const r of [f,c,e,k,d,t])if(r.error)throw r.error;
 F=f.data.map(x=>({...x,dech:x.dech||"",cree:x.cree}));CH=c.data;EQ=e.data;CAM=k.data.map(x=>({id:x.id,nom:x.nom,desc:x.descr,immat:x.immat,veh:x.vehicule||null}));
 DECH=d.data;TOURS=t.data.map(versTour);LEGS.clear();TOURS.forEach(x=>retenirTrace(x.trace));
}
async function sauver(table,o){const r=ligne(table,o);
 // Chauffeurs : la base n'autorise à modifier que nom, tel et code (pas d'upsert, qui réécrirait aussi id et entreprise).
 if(table==="chauffeurs"){const {id,entreprise_id,...ch}=r;const {data,error}=await sb.from(table).update(ch).eq("id",id).select("id");if(error)throw error;
  if(data&&data.length)return;const {error:e2}=await sb.from(table).insert(r);if(e2)throw e2;return}
 let {error}=await sb.from(table).upsert(r);
 // Base pas encore à jour (colonne camions.vehicule absente) : enregistre le camion sans son gabarit.
 if(error&&table==="camions"&&/vehicule/i.test(error.message||"")){delete r.vehicule;({error}=await sb.from(table).upsert(r));if(!error)toast("Gabarit non enregistré : la base doit être mise à jour.",5000)}
 // Base pas encore à jour (colonne tournees.import absente) : la tournée s'enregistre sans son état d'import.
 if(error&&table==="tournees"&&/import/i.test(error.message||"")&&"import" in r){delete r.import;({error}=await sb.from(table).upsert(r))}
 if(error)throw error}
async function sauverPlusieurs(table,os){if(!os.length)return;for(let i=0;i<os.length;i+=500){const {error}=await sb.from(table).upsert(os.slice(i,i+500).map(o=>ligne(table,o)));if(error)throw error}}
async function supprimer(table,ids){ids=[].concat(ids);if(!ids.length)return;const {error}=await sb.from(table).delete().in("id",ids);if(error)throw error}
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
  fiches:F,chauffeurs:CH,equipiers:EQ,camions:CAM,dechetteries:DECH,
  tournees:TOURS.map(t=>({id:t.id,date:t.date||null,chauffeur:t.ch||null,camion:t.cam||null,equipiers:t.eq,dechetterie:t.dech||null,arrets:t.ids,envoyee:t.envoyee,prog:t.prog,statuts:t.st,etape:t.i}))}}
