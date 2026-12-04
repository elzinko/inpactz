/* ===== composants et données partagés (chauffeur + admin) ===== */
const sv=(d,w=2)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I={
 doc:sv('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'),
 route:sv('<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8.5a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16"/>'),
 users:sv('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>'),
 upload:sv('<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'),
 dl:sv('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'),
 search:sv('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
 pen:sv('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
 cam:sv('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'),
 xls:sv('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>'),
 phone:sv('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>'),
 nav:sv('<path d="m3 11 19-9-9 19-2-8-8-2z"/>'),
 check:sv('<path d="M20 6 9 17l-5-5"/>',2.6),
 x:sv('<path d="M18 6 6 18M6 6l12 12"/>',2.6),
 prev:sv('<path d="M15 18l-6-6 6-6"/>',2.6),
 next:sv('<path d="M9 18l6-6-6-6"/>',2.6),
 plus:sv('<path d="M12 5v14M5 12h14"/>',2.5),
 trash:sv('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
 copy:sv('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
 out:sv('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
 sort:sv('<path d="M7 15l5 5 5-5M7 9l5-5 5 5"/>'),
 down:sv('<path d="M7 10l5 5 5-5"/>'),
 up:sv('<path d="M7 14l5-5 5 5"/>'),
 cal:sv('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
 warn:sv('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>'),
 clock:sv('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
 truck:sv('<path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>'),
 bin:sv('<path d="M3 7h18M6 7l1 13h10l1-13M9 7V4h6v3"/><path d="M10 11v6M14 11v6"/>')
};


/* ===== données (chargées depuis la base, voir bdd.js) ===== */
let DEPOT={lat:null,lon:null,adr:""};
let F=[],CH=[],EQ=[],CAM=[],DECH=[],TOURS=[];
const pad2=n=>String(n).padStart(2,"0");
const dateLocale=(d=new Date())=>`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
let TODAY=dateLocale();
const uid=()=>crypto.randomUUID();

const D=id=>DECH.find(d=>d.id===id);
const dechStop=id=>{const d=D(id);return d&&{...d,id:"D:"+id,isDech:true,prenom:"",email:"",infos:[horairesTexte(d.horaires),d.infos].filter(Boolean).join(". ")}};

/* ---------- horaires d'ouverture : format OpenStreetMap « opening_hours » (sous-ensemble courant) ----------
   « Mo-Fr 09:00-12:00,14:00-18:00; Sa 09:00-12:00 » ↔ 7 listes de créneaux [début, fin] en minutes, lundi d'abord.
   Un jour absent est fermé. Un texte libre non reconnu reste affiché tel quel (ouverture inconnue). */
const JOURS=["Mo","Tu","We","Th","Fr","Sa","Su"],JOURS_FR=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
const hm=s=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(s).trim());return m?+m[1]*60+ +m[2]:NaN};
const hhmm=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
const hfr=n=>Math.floor(n/60)+"h"+(n%60?String(n%60).padStart(2,"0"):"");
/** Heure (ex. 7h32) d'un instant pointé. */
const heureDe=iso=>{const d=new Date(iso);return hfr(d.getHours()*60+d.getMinutes())};
/** Temps réel d'une tournée, du départ au retour au dépôt pointés par le chauffeur (minutes), sinon null. */
const tempsReel=t=>{if(!t.parti||!t.rentre)return null;const m=Math.round((new Date(t.rentre)-new Date(t.parti))/60000);return m>0&&m<24*60?m:null};
function lireHoraires(s){s=String(s||"").trim();if(!s)return null;if(s==="24/7")return JOURS.map(()=>[[0,1440]]);
 const J="(?:Mo|Tu|We|Th|Fr|Sa|Su)",re=new RegExp(`^(${J}(?:\\s*-\\s*${J})?(?:\\s*,\\s*${J}(?:\\s*-\\s*${J})?)*)(?:\\s*,\\s*PH)?\\s+(.+)$`);
 const sem=JOURS.map(()=>[]);let ok=false;
 for(let r of s.split(";")){r=r.trim();if(!r||/^(PH|SH)\b/.test(r))continue;const m=re.exec(r);if(!m)return null;
  const jours=new Set();for(const p of m[1].split(",")){const [a,b]=p.split("-").map(x=>JOURS.indexOf(x.trim()));if(b===undefined)jours.add(a);else for(let i=a;;i=(i+1)%7){jours.add(i);if(i===b)break}}
  const t=m[2].trim(),cr=[];
  if(!/^(off|closed)$/i.test(t))for(const p of t.split(",")){const x=/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(p.trim());if(!x)return null;cr.push([hm(x[1]),hm(x[2])])}
  jours.forEach(j=>sem[j]=cr.map(c=>[...c]));ok=true}
 return ok?sem:null}
function grouperJours(sem,cle,nomJour,sep){const out=[];
 for(let i=0;i<7;){if(!sem[i].length){i++;continue}let j=i;while(j+1<7&&cle(sem[j+1])===cle(sem[i]))j++;
  out.push((j>i?nomJour(i)+(j>i+1?sep:",")+nomJour(j):nomJour(i))+" "+cle(sem[i]));i=j+1}
 return out}
const ecrireHoraires=sem=>grouperJours(sem,c=>c.map(x=>hhmm(x[0])+"-"+hhmm(x[1])).join(","),i=>JOURS[i],"-").join("; ");
/** Horaires lisibles : « Lun–Ven 9h–12h, 14h–18h · Sam 9h–12h ». */
function horairesTexte(s){const sem=lireHoraires(s);if(!sem)return String(s||"");
 const t=grouperJours(sem,c=>c.map(x=>hfr(x[0])+"–"+hfr(x[1])).join(", "),i=>JOURS_FR[i],"–");return t.length?t.join(" · "):"Fermé"}
/** Créneaux du jour (date AAAA-MM-JJ) : [] si fermé, null si les horaires sont inconnus. */
function creneauxJour(s,date){const sem=lireHoraires(s);if(!sem||!date)return null;return sem[(new Date(date+"T12:00").getDay()+6)%7]}
const ouvertureJour=(d,date)=>{const c=creneauxJour(d&&d.horaires,date);return c==null?"":c.length?c.map(x=>hfr(x[0])+"–"+hfr(x[1])).join(", "):"fermée ce jour"};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const G=id=>typeof id==="string"&&id.startsWith("D:")?dechStop(id.slice(2)):F.find(f=>f.id===id);
const nb=n=>(+n||0).toLocaleString("fr-FR",{maximumFractionDigits:1});
const fdur=m=>{m=Math.round(m);const h=Math.floor(m/60);return h?`${h} h ${String(m%60).padStart(2,"0")}`:`${m} min`};
const fdate=d=>!d?"Non planifiée":new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short"});
const $=s=>document.querySelector(s);
const fullName=f=>`${(f.nom||"").toUpperCase()} ${f.prenom||""}`.trim();
const aPos=p=>p&&p.lat!=null&&p.lon!=null;

/* distances : tronçons routiers enregistrés avec les tournées, sinon vol d'oiseau × 1,3 */
function hav(a,b){const r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r;const x=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 2*6371*Math.asin(Math.sqrt(x))*1.3}
const pkey=p=>(+p.lat).toFixed(5)+","+(+p.lon).toFixed(5);
function decPoly(s){let i=0,la=0,lo=0;const o=[];while(i<s.length){for(let k=0;k<2;k++){let sh=0,r=0,b;do{b=s.charCodeAt(i++)-63;r|=(b&31)<<sh;sh+=5}while(b>=32);const d=r&1?~(r>>1):r>>1;k?lo+=d:la+=d}o.push([la/1e5,lo/1e5])}return o}
const LEGS=new Map();
function retenirTrace(trace){(trace||[]).forEach(l=>{if(l&&l.a&&l.b)LEGS.set(l.a+"|"+l.b,l)})}
function leg(a,b){if(!aPos(a)||!aPos(b))return null;const k1=pkey(a),k2=pkey(b);if(k1===k2)return{km:0,min:0,g:[[a.lat,a.lon]]};
 let r=LEGS.get(k1+"|"+k2),rev=false;if(!r){r=LEGS.get(k2+"|"+k1);rev=true}if(!r||!r.route)return null;
 if(!r._g)r._g=decPoly(r.g);return{km:r.km,min:r.min,g:rev?[...r._g].reverse():r._g}}
const dist=(a,b)=>{const l=leg(a,b);return l?l.km:(aPos(a)&&aPos(b)?hav(a,b):0)};
function chemin(ids){return [DEPOT,...ids.map(G).filter(Boolean),DEPOT].filter(aPos)}
function km(ids){const f=chemin(ids);let s=0;for(let i=0;i<f.length-1;i++)s+=dist(f[i],f[i+1]);return s}
function minutes(ids){const f=chemin(ids);let s=0;for(let i=0;i<f.length-1;i++){const l=leg(f[i],f[i+1]);s+=l?l.min:hav(f[i],f[i+1])/38*60}return s}
/* ---------- types d'intervention ----------
   Propres à chaque entreprise : nom, couleur, durée sur place. Un arrêt prend la durée du type de sa fiche,
   sinon celle du type de la tournée, sinon 8 minutes. */
let TYPES=[];
const TY=id=>id&&TYPES.find(y=>y.id===id);
const ARRET_MIN=8,DECH_MIN=15;
function arretMin(id,t){const g=G(id);if(!g)return 0;if(g.isDech)return DECH_MIN;const y=TY(g.type_id)||TY(t&&t.type);return y?+y.duree||0:ARRET_MIN}
const typeChip=(id,court)=>{const y=TY(id);return y?`<span class="chip ty" style="--ty:${esc(y.couleur)}" title="${esc(y.nom)}"><i></i>${court?"":esc(y.nom)}</span>`:""};
/* Champs propres à un type : { id, libelle, type, options[], unite, qui, alias }.
   qui : « bureau » (jamais montré au chauffeur), « voit » (montré), « remplit » (saisi par le chauffeur sur place). */
const TYPES_CHAMP=[["texte","Texte"],["long","Texte long"],["nombre","Nombre"],["date","Date"],["heure","Heure"],["case","Case à cocher"],["choix","Choix dans une liste"],["multiple","Plusieurs choix"],["telephone","Téléphone"],["email","E-mail"]];
const QUI_CHAMP=[["bureau","Bureau seulement"],["voit","Montré au chauffeur"],["remplit","Rempli par le chauffeur"]];
const champsDe=typeId=>{const y=TY(typeId);return y&&Array.isArray(y.champs)?y.champs:[]};
/** Valeurs d'un passage : champs du bureau et montrés au chauffeur (sur la fiche), champs « remplit » saisis pendant cette tournée. */
function valeurs(t,id){const g=G(id);if(!g)return{};const d={...(g.donnees||{})};champsDe(g.type_id||t.type).filter(c=>c.qui==="remplit").forEach(c=>delete d[c.id]);
 return{...d,...((t.saisies||{})[id]||{})}}
/** Fiche de synthèse d'une tournée : sur les arrêts faits, total des champs « nombre » rangés dans une catégorie
   (ex. m³ d'incinérables, de gravats…) et des autres champs « nombre » remplis par le chauffeur (ex. montants encaissés). */
function synthese(t){const cats={},autres={},add=(o,k,lib,unite,v)=>{const e=o[k]=o[k]||{lib,unite,v:0,n:0};e.v+=v;e.n++};
 t.ids.forEach(id=>{if(t.st[id]!=="ok")return;const g=G(id);if(!g)return;const y=TY(g.type_id)||TY(t.type);if(!y)return;const d=valeurs(t,id);
  (y.champs||[]).filter(c=>c.type==="nombre").forEach(c=>{if(vide(d[c.id]))return;const v=+d[c.id];if(!Number.isFinite(v))return;
   const cat=(c.categorie||"").trim();if(cat)add(cats,cat.toLowerCase()+"|"+(c.unite||""),cat,c.unite||"",v);
   else if(c.qui==="remplit")add(autres,c.libelle.toLowerCase()+"|"+(c.unite||""),c.libelle,c.unite||"",v)})});
 const tri=o=>Object.values(o).sort((a,b)=>a.lib.localeCompare(b.lib,"fr"));
 const n=v=>t.ids.filter(i=>t.st[i]===v);
 return{cats:tri(cats),autres:tri(autres),faits:n("ok"),pasFaits:n("ko"),sautes:n("saute"),restants:t.ids.filter(i=>!t.st[i])}}
const valUnite=e=>`${String(Math.round(e.v*100)/100).replace(".",",")}${e.unite?" "+e.unite:""}`;
const vide=v=>v==null||v===""||v===false||(Array.isArray(v)&&!v.length);
function valeurLisible(c,v){if(vide(v))return"";
 if(c.type==="case")return"Oui";if(c.type==="date"){const d=new Date(v+"T12:00:00");return isNaN(d)?String(v):d.toLocaleDateString("fr-FR")}
 if(c.type==="multiple")return[].concat(v).join(", ");if(c.type==="nombre")return nb(v)+(c.unite?" "+c.unite:"");return String(v)}
/** Champ de saisie d'un champ de type (id du DOM : préfixe + id du champ). */
function saisieChamp(c,v,pre){const id=pre+c.id,lab=esc(c.libelle)+(c.unite&&c.type==="nombre"?` (${esc(c.unite)})`:"");
 if(c.type==="case")return`<label class="f ck"><input type="checkbox" id="${id}" ${v?"checked":""}> ${esc(c.libelle)}</label>`;
 if(c.type==="choix")return`<label class="f">${lab}<select id="${id}"><option value=""></option>${(c.options||[]).map(o=>`<option ${o===v?"selected":""}>${esc(o)}</option>`).join("")}</select></label>`;
 if(c.type==="multiple")return`<div class="f"><span>${lab}</span><div class="chips">${(c.options||[]).map((o,k)=>`<label class="chip ck"><input type="checkbox" id="${id}-${k}" ${[].concat(v||[]).includes(o)?"checked":""}> ${esc(o)}</label>`).join("")}</div></div>`;
 if(c.type==="long")return`<label class="f">${lab}<textarea id="${id}">${esc(v||"")}</textarea></label>`;
 const t={nombre:"text",date:"date",heure:"time",telephone:"tel",email:"email"}[c.type]||"text";
 return`<label class="f">${lab}<input type="${t}" id="${id}" value="${esc(v??"")}" ${c.type==="nombre"?'inputmode="decimal"':""} autocomplete="off"></label>`}
function lireChamp(c,pre){const id=pre+c.id,e=document.getElementById(id);
 if(c.type==="multiple")return(c.options||[]).filter((o,k)=>document.getElementById(`${id}-${k}`)?.checked);
 if(!e)return undefined;if(c.type==="case")return e.checked;
 if(c.type==="nombre"){const x=parseFloat(String(e.value).replace(/\s/g,"").replace(",","."));return Number.isFinite(x)?x:""}
 return e.value.trim()}
const duree=(ids,t)=>minutes(ids)+ids.reduce((s,id)=>s+arretMin(id,t),0);

/* ---------- heures de passage ----------
   À partir de l'heure de départ du dépôt (« 07:30 », 8 h si vide), heure d'arrivée prévue à chaque arrêt. */
const DEPART_DEFAUT="08:00";
function passages(ids,t){const dep=hm((t&&t.depart)||DEPART_DEFAUT);let h=isNaN(dep)?480:dep,prev=aPos(DEPOT)?DEPOT:null;const out={};
 ids.forEach(id=>{const g=G(id);if(!g)return;if(prev&&aPos(g)){const l=leg(prev,g);h+=l?l.min:hav(prev,g)/38*60}if(aPos(g))prev=g;
  out[id]={arrivee:Math.round(h)};h+=arretMin(id,t);out[id].fin=Math.round(h)});
 out.retour=Math.round(h+(prev&&aPos(DEPOT)&&prev!==DEPOT?(leg(prev,DEPOT)?.min??hav(prev,DEPOT)/38*60):0));return out}
/** Ouverture d'un lieu à l'heure d'arrivée prévue : "" si ouvert ou horaires inconnus, sinon un message. */
function horaireArrivee(lieu,date,arrivee,fin){const c=creneauxJour(lieu&&lieu.horaires,date);if(c==null||arrivee==null)return"";
 if(!c.length)return`${lieu.nom} est fermée ce jour-là.`;
 if(c.some(x=>arrivee>=x[0]&&fin<=x[1]))return"";
 const plages=c.map(x=>hfr(x[0])+"–"+hfr(x[1])).join(", "),suiv=c.find(x=>x[0]>arrivee);
 if(suiv&&suiv[0]-arrivee<=90)return`Arrivée prévue à ${hfr(arrivee)} à ${lieu.nom}, qui ${c[0][0]<arrivee?"rouvre":"ouvre"} à ${hfr(suiv[0])} : ${fdur(suiv[0]-arrivee)} d'attente (ouverte ${plages}).`;
 return`Arrivée prévue à ${hfr(arrivee)} à ${lieu.nom}, fermée à cette heure (ouverte ${plages}).`}
/** Alertes d'horaires d'une tournée datée (déchetterie de fin). */
function alertesHoraires(t){if(!t||!t.date||!t.dech||!D(t.dech))return[];const ids=seq(t),p=passages(ids,t),k="D:"+t.dech;
 const m=horaireArrivee(D(t.dech),t.date,p[k]&&p[k].arrivee,p[k]&&p[k].fin);return m?[m]:[]}
const nearestDech=p=>aPos(p)?(DECH.filter(aPos).reduce((b,d)=>!b||hav(p,d)<hav(p,b)?d:b,null)?.id||""):"";
/** Déchetterie la plus demandée par ces fiches ; un jour donné, celles fermées ce jour passent après (la plus proche ouverte sinon). */
function proposeDech(ids,date){const n={};ids.forEach(id=>{const f=G(id);if(f&&f.dech&&D(f.dech))n[f.dech]=(n[f.dech]||0)+1});
 const ferme=id=>{const c=creneauxJour(D(id).horaires,date);return!!c&&!c.length};
 const best=Object.entries(n).sort((a,b)=>ferme(a[0])-ferme(b[0])||b[1]-a[1])[0];if(!best)return"";
 if(ferme(best[0])){const pts=ids.map(G).filter(aPos);const ouvertes=DECH.filter(d=>aPos(d)&&!ferme(d.id));
  if(pts.length&&ouvertes.length){const c={lat:pts.reduce((s,p)=>s+ +p.lat,0)/pts.length,lon:pts.reduce((s,p)=>s+ +p.lon,0)/pts.length};return ouvertes.reduce((b,d)=>!b||hav(c,d)<hav(c,b)?d:b,null).id}}
 return best[0]}
const seq=t=>t.dech&&D(t.dech)?[...t.ids,"D:"+t.dech]:t.ids;

const T=id=>TOURS.find(x=>x.id===id);
const CHn=id=>(CH.find(c=>c.id===id)||{nom:"Sans chauffeur"}).nom;
const addDays=(d,n)=>{const x=new Date(d+"T12:00:00");x.setDate(x.getDate()+n);return dateLocale(x)};
const PROG={veille:"La veille à 18 h",jourj:"Le jour même à 6 h"};
const PN=id=>(EQ.find(e=>e.id===id)||CH.find(c=>c.id===id)||{nom:"?"}).nom;
const CAMn=id=>(CAM.find(c=>c.id===id)||{nom:"Sans camion"}).nom;
const tName=t=>t.nom||[...new Set(t.ids.map(i=>G(i)?.ville).filter(Boolean))].slice(0,2).join(", ")||"Tournée sans client";
const equipe=t=>[CHn(t.ch),...(t.eq||[]).map(PN)];
/* Heure de Paris : la veille 18 h ou le jour J 6 h (comme la base). */
function heureParis(d,h){const guess=new Date(d+"T"+pad2(h)+":00:00Z");const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",hour:"2-digit",hour12:false}).format(guess);return new Date(guess.getTime()-((+p-h+24)%24)*3600e3)}
function partie(t){if(!t.date)return false;if(t.envoyee)return true;if(t.prog==="veille")return Date.now()>=heureParis(addDays(t.date,-1),18).getTime();if(t.prog==="jourj")return Date.now()>=heureParis(t.date,6).getTime();return false}
function statut(t){if(!t.date)return["Non planifiée",""];if(!partie(t))return t.prog?["Programmée","warn"]:["Brouillon",""];const d=Object.keys(t.st).length;if(d&&d>=seq(t).length)return["Terminée","ok"];if(d)return["En cours","info"];return["Envoyée","sp"]}
/* Statut d'une étape : fait, pas fait, ou pas allé (« saute » : le chauffeur n'y va pas, ses kilomètres sortent de l'estimation). */
const ST_LIB={ok:"Fait",ko:"Pas fait",saute:"Pas allé"},ST_CL={ok:"ok",ko:"bad",saute:"skip"};
const stCl=s=>ST_CL[s]||"";
/** Étapes réellement parcourues (sans celles où le chauffeur n'est pas allé). */
const seqFaite=t=>seq(t).filter(id=>t.st[id]!=="saute");
/** Kilomètres réels relevés au compteur du camion, sinon null. */
const kmReel=t=>{if(t.kmDep==null||t.kmRet==null)return null;const d=t.kmRet-t.kmDep;return d>=0&&d<3000?d:null};
const progBar=(t,cur)=>`<div class="prog">${seq(t).map((id,j)=>`<i class="${stCl(t.st[id])||(cur!=null&&j===cur?"cur":"")}"></i>`).join("")}</div>`;

/* ===== cartes : fond OpenStreetMap (Leaflet), tracés routiers, plein écran, zoom ===== */
const MZ={},MS={};let MFS=null;const CARTES=[];
function mapSVG(ids,o={}){
 ids=ids.filter(G);const key=(o.focus?"f":"")+(o.h||240)+":"+ids.join(",");MS[key]={ids,o};
 const fs=MFS===key,fit=o.fitCur&&o.cur!=null,Z=MZ[key]||{};
 let s=`<div class="lmap" data-mk="${esc(key)}"></div><div class="zc"><button type="button" data-z="fs" aria-label="${fs?"Quitter le plein écran":"Plein écran"}">${fs?"✕":"⛶"}</button></div>`;
 if(fit)s+=`<button type="button" class="zview" data-z="view">${Z.whole?"Voir l'étape":"Voir toute la tournée"}</button>`;
 if(fs&&o.cur!=null&&ids[o.cur]){const c=G(ids[o.cur]);s+=`<div class="zname">${c.isDech?"Dé":o.cur+1} · ${esc(c.isDech?c.nom:fullName(c))}</div>`}
 return s}
function marqueur(p,i,o){const st=o.st?o.st[p.id]:null,cur=o.cur===i;
 const cls=["pin",p.isDech?"dech":"",stCl(st),cur?"cur":"",o.cur!=null&&!cur&&i!==o.cur-1?"dim":""].join(" ");
 const txt=o.labels===false?"":p.isDech?"Dé":String(i+1);const sz=cur?30:24;
 return L.divIcon({className:"",html:`<span class="${cls}">${txt}</span>`,iconSize:[sz,sz],iconAnchor:[sz/2,sz/2]})}
function monterCartes(){
 for(let k=CARTES.length-1;k>=0;k--){if(!document.body.contains(CARTES[k].el)){CARTES[k].map.remove();CARTES.splice(k,1)}}
 if(typeof L==="undefined")return;
 document.querySelectorAll(".lmap[data-mk]").forEach(el=>{
  if(el._carte)return;const key=el.dataset.mk,m=MS[key];if(!m)return;const {ids,o}=m;
  const host=el.closest(".map");if(host)host.classList.toggle("mfs",MFS===key);
  const map=L.map(el,{zoomControl:true,attributionControl:true,tap:true});el._carte=map;CARTES.push({el,map});
  map.attributionControl.setPrefix("");
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);
  const pts=ids.map(G),hasCur=o.cur!=null,b=[];const legs=[];
  if(o.route!==false&&ids.length&&aPos(DEPOT)){const f=[DEPOT,...pts,DEPOT].filter(aPos);for(let i=0;i<f.length-1;i++)legs.push(leg(f[i],f[i+1])||{g:[[f[i].lat,f[i].lon],[f[i+1].lat,f[i+1].lon]],straight:true})}
  const cs=getComputedStyle(document.body),col=v=>cs.getPropertyValue(v).trim()||"#0f6b4f";
  legs.forEach((l,i)=>{const isCur=hasCur&&i===o.cur;
   L.polyline(l.g,{color:"#fff",weight:isCur?9:6,opacity:hasCur&&!isCur?.35:.8,interactive:false}).addTo(map);
   L.polyline(l.g,{color:isCur?col("--signal"):col("--accent"),weight:isCur?5:3.5,opacity:hasCur&&!isCur?.45:1,dashArray:l.straight?"5 7":null,interactive:false}).addTo(map);
   l.g.forEach(p=>b.push(p))});
  if(o.route!==false&&aPos(DEPOT)&&!o.focus){L.marker([DEPOT.lat,DEPOT.lon],{icon:L.divIcon({className:"",html:'<span class="pin depot">D</span>',iconSize:[24,24],iconAnchor:[12,12]}),title:"Dépôt"}).addTo(map);b.push([DEPOT.lat,DEPOT.lon])}
  pts.forEach((p,i)=>{if(!aPos(p))return;const mk=L.marker([p.lat,p.lon],{icon:marqueur(p,i,o),title:p.isDech?p.nom:fullName(p),zIndexOffset:o.cur===i?1000:0}).addTo(map);
   if(o.act)mk.on("click",()=>document.dispatchEvent(new CustomEvent("carte-choix",{detail:{act:o.act,i,id:ids[i]}})));b.push([p.lat,p.lon])});
  const Z=MZ[key]||(MZ[key]={});
  const fitCur=o.fitCur&&hasCur&&!Z.whole&&legs[o.cur];
  if(Z.view&&Z.cur===o.cur&&Z.whole2===Z.whole)map.setView(Z.view.c,Z.view.z,{animate:false});
  else if(o.focus&&pts[0]&&aPos(pts[0]))map.setView([pts[0].lat,pts[0].lon],15);
  else if(fitCur)map.fitBounds(L.latLngBounds(legs[o.cur].g),{padding:[34,34],maxZoom:17});
  else if(b.length)map.fitBounds(L.latLngBounds(b),{padding:[24,24],maxZoom:16});
  else map.setView([46.6,2.4],5);
  Z.cur=o.cur;Z.whole2=Z.whole;
  map.on("moveend",()=>{Z.view={c:map.getCenter(),z:map.getZoom()}});
 });
 document.body.style.overflow=MFS||document.body.dataset.panel==="1"?"hidden":"";
}
function redessinerCarte(key){const el=document.querySelector(`.lmap[data-mk="${CSS.escape(key)}"]`);if(!el)return;const host=el.parentElement;
 const m=MS[key];host.innerHTML=mapSVG(m.ids,m.o);monterCartes();}
document.addEventListener("click",e=>{const b=e.target.closest("[data-z]");if(!b)return;e.stopPropagation();e.preventDefault();
 const el=b.closest(".map").querySelector(".lmap"),key=el.dataset.mk,Z=MZ[key]||(MZ[key]={});
 if(b.dataset.z==="fs"){MFS=MFS===key?null:key;delete Z.view}
 else if(b.dataset.z==="view"){Z.whole=!Z.whole;delete Z.view}
 redessinerCarte(key)},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&MFS){const k=MFS;MFS=null;delete (MZ[k]||{}).view;redessinerCarte(k)}});

let toastT;function toast(m,ms=2600){let e=$("#toast");if(!e){e=document.createElement("div");e.id="toast";e.className="toast";e.setAttribute("role","status");document.body.appendChild(e)}e.textContent=m;e.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>e.hidden=true,ms)}

/* Appli installable (raccourci sur l'écran d'accueil) */
if("serviceWorker" in navigator&&location.protocol==="https:")addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
