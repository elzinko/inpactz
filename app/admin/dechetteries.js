/* Déchetteries : liste, import d'un tableau, et choix sur la carte parmi celles d'OpenStreetMap autour du dépôt. */
const OVERPASS=["https://overpass-api.de/api/interpreter","https://overpass.private.coffee/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
const sansAccent=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g," ").trim();
/** Déjà dans la liste : même nom et même commune, ou à moins de 150 m d'une déchetterie connue. */
const dejaConnue=o=>DECH.some(d=>(sansAccent(d.nom)===sansAccent(o.nom)&&sansAccent(d.ville)===sansAccent(o.ville))||(aPos(d)&&aPos(o)&&hav(d,o)<.15));

function dechView(){
 const ajout=!!S.dosm;
 return `<div class="head"><div><h2>Déchetteries</h2><p class="lead small">Chaque fiche propose une déchetterie. La tournée se termine par celle que vous choisissez.</p></div>
 <div class="row"><label class="btn" for="dxIn" title="Une ligne par déchetterie (.xlsx, .xls, .ods, .csv)">${I.xls}Importer une liste</label><button class="btn ${ajout?"on":"pri"}" data-act="dOsm">${ajout?I.x+"Fermer l'ajout":I.plus+"Ajouter"}</button>
 <input type="file" id="dxIn" accept=".xlsx,.xls,.ods,.csv" hidden></div></div>
 ${S.dimp?dechImportView():""}${ajout?dechOsmView():""}
 ${DECH.length?(ajout?"":dechCarteListe())
 :ajout||S.dimp?"":`<div class="empty">Aucune déchetterie pour l'instant. Touchez « Ajouter » : la carte montre celles autour du dépôt, et vous pouvez chercher un lieu par son nom ou son adresse.</div>`}`}
/** Carte principale, avec la liste dessous. Un clic sur un nom ou sur un repère ouvre la fiche dans le panneau de droite. */
function dechCarteListe(){
 const sel=S.panel==="dech"&&S.form?S.form.id:"";
 return `<div class="dsplit"><div class="map dcarte">${mapSVG(DECH.map(d=>"D:"+d.id),{h:420,route:false,labels:true,act:"dechFiche"})}</div><div class="dliste" role="list">${DECH.map(d=>{const c=creneauxJour(d.horaires,TODAY),nf=F.filter(f=>f.dech===d.id).length;
  return `<button type="button" class="dl${d.id===sel?" on":""}" role="listitem" data-dech="${d.id}"${d.id===sel?' aria-current="true"':""}><span class="pin dech">Dé</span><span class="grow"><b>${esc(d.nom)}</b><br><span class="small muted">${esc([d.adr,[d.cp,d.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ")||"Adresse à compléter")}</span><br><span class="small">${c==null?'<span class="muted">Horaires non renseignés</span>':`<span class="chip ${c.length?"ok":""}">${c.length?"Ouverte aujourd'hui":"Fermée aujourd'hui"}</span>`} <span class="muted">· ${nf} fiche${nf>1?"s":""}</span></span>${aPos(d)?"":'<br><span class="small" style="color:var(--bad)">Pas placée sur la carte</span>'}</span></button>`}).join("")}</div></div>`}
document.addEventListener("carte-choix",e=>{const {act,id}=e.detail||{};if(act!=="dechFiche"||!id)return;const d=D(String(id).replace(/^D:/,""));if(!d)return;S.form={...d};S.panel="dech";S.confirm=false;render()});

/* ---------- horaires : saisie jour par jour, deux créneaux ---------- */
function horairesEditeur(s){const sem=lireHoraires(s),illisible=!!String(s||"").trim()&&!sem,v=sem||JOURS.map(()=>[]);
 const t=(i,k)=>{const c=v[i][k>>1];return `<input type="time" step="300" id="h-${i}-${k}" value="${c?hhmm(c[k&1]===1440?1439:c[k&1]):""}" aria-label="${JOURS_FR[i]} ${["ouverture","fermeture"][k&1]} ${k<2?"1":"2"}">`};
 return `${illisible?`<p class="note small">Horaires actuels, à ressaisir ci-dessous pour pouvoir vérifier l'ouverture le jour d'une tournée : <b>${esc(s)}</b></p>`:""}
 <div class="hor"><span></span><span class="small muted">Matin ou journée</span><span class="small muted">Après-midi</span>
 ${JOURS_FR.map((j,i)=>`<b>${j}</b><span class="hc">${t(i,0)}<span>–</span>${t(i,1)}</span><span class="hc">${t(i,2)}<span>–</span>${t(i,3)}</span>`).join("")}</div>
 <div class="between"><span class="small muted">Jour sans horaire : fermé.</span><button type="button" class="btn ghost sm" data-act="horCopie">Copier lundi sur mar.–ven.</button></div>`}
function lireEditeurHoraires(brut){
 const sem=JOURS.map((_,i)=>{const c=[];for(const k of [0,2]){const a=hm($(`#h-${i}-${k}`).value),b=hm($(`#h-${i}-${k+1}`).value);if(a<b)c.push([a,b===1439?1440:b])}return c});
 const s=ecrireHoraires(sem);return s||(String(brut||"").trim()&&!lireHoraires(brut)?brut:"")}

/* ---------- import d'un tableau ---------- */
const DEV_DECH=[["lat",/^(lat|latitude)$/i],["lon",/^(lon|lng|long|longitude)$/i],["cp",/^(cp|code ?postal|c\.p\.?)$/i],["ville",/^(ville|commune|localit)/i],
 ["tel",/(t[ée]l|phone|portable)/i],["horaires",/(horaire|ouverture)/i],["infos",/(consigne|infos?|commentaire|remarque|observation)/i],["adr",/(adresse|rue|voie|address)/i],["nom",/(nom|d[ée]chetterie|site|libell[ée]|name)/i]];
function lignesVersDech(tab){
 const col=tab.tete.map(h=>{h=String(h||"").trim();for(const [k,re] of DEV_DECH)if(re.test(h))return k;return""});
 if(!col.includes("nom")&&!col.includes("adr"))col[0]="nom";
 const nb=v=>{const x=parseFloat(String(v).replace(",","."));return Number.isFinite(x)?x:null};
 return tab.corps.map(r=>{const o={nom:"",adr:"",cp:"",ville:"",tel:"",horaires:"",infos:"",lat:null,lon:null};
  col.forEach((k,i)=>{const v=String(r[i]??"").trim();if(!k||!v)return;if(k==="lat"||k==="lon")o[k]=nb(v);else o[k]=o[k]?o[k]+" "+v:v});
  if(o.cp&&/^\d{4}$/.test(o.cp))o.cp="0"+o.cp;
  if(!o.cp&&o.adr){const m=o.adr.match(RE_CPVILLE);if(m){o.cp=m[1];o.ville=o.ville||titre(m[2]);o.adr=propre(o.adr.replace(m[0],"").replace(/[,\s]+$/,""))}}
  if(!o.nom&&o.ville)o.nom="Déchetterie de "+o.ville;
  if(o.tel)o.tel=normTel(o.tel);
  return o}).filter(o=>o.nom&&(o.adr||o.ville||aPos(o)))}
function dechImportView(){const {nom,rows}=S.dimp,nNew=rows.filter(o=>!dejaConnue(o)).length;
 return `<div class="card"><div class="between"><h3>Import : ${esc(nom)}</h3><button class="btn ghost sm" data-act="dImpNon" aria-label="Fermer">${I.x}</button></div>
 ${rows.length?`<div class="tblw"><table class="dt"><thead><tr><th>Nom</th><th>Adresse</th><th>Horaires</th><th></th></tr></thead><tbody>${rows.slice(0,100).map(o=>`<tr style="cursor:default"><td><b>${esc(o.nom)}</b></td><td>${esc([o.adr,[o.cp,o.ville].filter(Boolean).join(" ")].filter(Boolean).join(", "))}</td><td class="small">${esc(horairesTexte(o.horaires))}</td><td>${dejaConnue(o)?'<span class="chip">Déjà dans la liste</span>':'<span class="chip ok">Nouvelle</span>'}</td></tr>`).join("")}</tbody></table></div>`
  :`<p class="small">Aucune déchetterie reconnue. Le tableau doit avoir une colonne « Nom » et une colonne « Adresse » (ou « Commune »).</p>`}
 <p class="small muted">Colonnes reconnues : nom, adresse, code postal, commune, téléphone, horaires, consignes, latitude et longitude. Les adresses sont placées sur la carte automatiquement.</p>
 <div class="row end"><button class="btn" data-act="dImpNon">Annuler</button><button class="btn pri" data-act="dImpOui" ${nNew&&!S.busy?"":"disabled"}>Importer ${nNew} déchetterie${nNew>1?"s":""}</button></div></div>`}

/* ---------- choix sur la carte (OpenStreetMap, sans clé) ---------- */
async function chercherDechOsm(rayonKm){
 const a=`(around:${Math.round(rayonKm*1000)},${(+DEPOT.lat).toFixed(5)},${(+DEPOT.lon).toFixed(5)})`;
 // Déchetteries, centres de transfert, et lieux dont le nom contient « déchetterie » (étiquetage variable dans OpenStreetMap).
 const q=`[out:json][timeout:25];(nwr["amenity"="recycling"]["recycling_type"="centre"]${a};nwr["amenity"="waste_transfer_station"]${a};nwr["name"~"d[ée]chett?erie|recyclerie|ressourcerie",i]${a};);out center tags;`;
 let err="";
 for(const u of OVERPASS){try{const r=await fetch(u,{method:"POST",body:"data="+encodeURIComponent(q),headers:{"Content-Type":"application/x-www-form-urlencoded"}});
   if(!r.ok){err="HTTP "+r.status;continue}const j=await r.json();const vus=new Set();
   return(j.elements||[]).map(osmVersDech).filter(o=>o&&!vus.has(o.osm)&&vus.add(o.osm)).sort((a,b)=>a.km-b.km)}catch(e){err=e.message}}
 throw new Error("Carte des déchetteries indisponible pour le moment ("+(err||"réseau")+"). Réessayez dans un instant.")}
function osmVersDech(x){const t=x.tags||{},lat=x.lat??x.center?.lat,lon=x.lon??x.center?.lon;if(lat==null||lon==null)return null;
 const ville=t["addr:city"]||"";
 const o={osm:x.type+"/"+x.id,nom:t.name||(ville?"Déchetterie de "+ville:"Déchetterie"),adr:[t["addr:housenumber"],t["addr:street"]].filter(Boolean).join(" "),cp:t["addr:postcode"]||"",ville,
  tel:normTel(t.phone||t["contact:phone"]||""),horaires:t.opening_hours||"",infos:t.operator?"Gestion : "+t.operator:"",lat,lon};
 o.km=hav(DEPOT,o);return o}
/** Lieu trouvé par la recherche (nom ou adresse) : même forme qu'une déchetterie OpenStreetMap, pour être coché et ajouté pareil. */
const lieuVersDech=x=>({osm:"q:"+(+x.lat).toFixed(5)+","+(+x.lon).toFixed(5),trouve:true,nom:x.nom||(x.ville?"Déchetterie de "+x.ville:"Déchetterie"),adr:x.rue||"",cp:x.cp||"",ville:x.ville||"",tel:"",horaires:"",infos:"",lat:+x.lat,lon:+x.lon,km:aPos(DEPOT)?hav(DEPOT,x):0});
const candidats=o=>[...(o.trouves||[]),...(o.liste||[]).filter(x=>!(o.trouves||[]).some(t=>hav(t,x)<.15))];
function dechOsmView(){const o=S.dosm;
 const tous=candidats(o),libres=tous.filter(x=>!dejaConnue(x)),n=libres.filter(x=>o.sel.has(x.osm)).length;
 const etat=o.etat==="charge"?"Recherche des déchetteries autour du dépôt…":o.etat==="err"?esc(o.err):(o.liste||[]).length?`${o.liste.length} déchetterie${o.liste.length>1?"s":""} connue${o.liste.length>1?"s":""} d'OpenStreetMap dans ce rayon.`:aPos(DEPOT)?"Aucune déchetterie référencée dans OpenStreetMap dans ce rayon : élargissez-le, ou cherchez-la par son nom.":"";
 const ligne=x=>{const deja=dejaConnue(x);return `<div class="osm-l${deja?" deja":""}${x.trouve?" trouve":""}"><input type="checkbox" id="osm-${esc(x.osm)}" data-osm="${esc(x.osm)}" ${deja?"checked disabled":o.sel.has(x.osm)?"checked":""}><label class="grow" for="osm-${esc(x.osm)}"><b>${esc(x.nom)}</b>${x.trouve?' <span class="chip">Recherche</span>':""}<br><span class="small muted">${esc([x.adr,[x.cp,x.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ")||"Adresse complétée à l'ajout")}${aPos(DEPOT)?` · ${nb(x.km)} km`:""}${deja?" · déjà dans la liste":""}</span></label>${deja?"":`<button type="button" class="btn ghost sm" data-act="dCompleter" data-k="${esc(x.osm)}" title="Ouvrir la fiche pour ajouter horaires et consignes">Compléter</button>`}</div>`};
 return `<div class="card"><h3>Ajouter des déchetteries</h3>
 <p class="small muted">La carte montre les déchetteries connues autour du dépôt. Cherchez aussi un lieu par son nom ou son adresse : il apparaît sur la carte. Cochez ceux à ajouter, ou « Compléter » pour saisir horaires et consignes tout de suite.</p>
 <form class="row" id="dChercheF"><input type="search" id="dCherche" class="grow" value="${esc(o.q||"")}" placeholder="Nom ou adresse, ex. déchetterie Montereau" autocomplete="off" aria-label="Rechercher un lieu"><button class="btn" type="submit">${o.qEtat==="charge"?"Recherche…":"Chercher"}</button></form>
 ${o.qEtat==="vide"?`<p class="small">Aucun lieu trouvé pour « ${esc(o.q)} ». Essayez avec la commune, ou <button type="button" class="btn ghost sm" data-act="newDech" style="text-decoration:underline;min-height:0;padding:0">saisissez-le à la main</button>.</p>`:""}
 ${aPos(DEPOT)?`<div class="row"><label class="f" style="flex-direction:row;align-items:center;gap:8px">Rayon<select id="dRayon">${[10,20,30,50].map(k=>`<option value="${k}" ${o.rayon===k?"selected":""}>${k} km</option>`).join("")}</select></label>
  <span class="small muted grow">${etat}</span>${o.etat==="err"?`<button class="btn sm" data-act="dOsmCharger">Réessayer</button>`:""}</div>`
  :`<p class="small">Indiquez l'adresse du dépôt dans l'onglet <button class="btn ghost sm" data-nav="compte" style="text-decoration:underline;min-height:0;padding:0">Compte</button> pour voir les déchetteries autour. La recherche par nom marche sans.</p>`}
 <div class="map" style="height:380px"><div id="osmMap" style="height:100%"></div></div>
 ${tous.length?`<div class="osm-liste">${tous.map(ligne).join("")}</div>`:""}
 <p class="small muted">Données © contributeurs OpenStreetMap. Vérifiez les horaires et consignes, ils peuvent manquer.</p>
 <div class="row end"><button type="button" class="btn ghost" data-act="newDech">${I.plus}Saisir à la main</button><span class="grow"></span><button class="btn pri" data-act="dOsmAjout" ${n&&!S.busy?"":"disabled"}>Ajouter ${n||""} déchetterie${n>1?"s":""}</button></div></div>`}
let CARTE_OSM=null;
function monterCarteOsm(){
 const el=document.getElementById("osmMap");
 if(CARTE_OSM&&(!el||!document.body.contains(CARTE_OSM.getContainer()))){CARTE_OSM.remove();CARTE_OSM=null}
 if(!el||typeof L==="undefined"||!S.dosm)return;const o=S.dosm,dep=aPos(DEPOT);
 const map=L.map(el,{zoomControl:true,attributionControl:true});CARTE_OSM=map;map.attributionControl.setPrefix("");
 L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);
 const ic=(cls,txt)=>L.divIcon({className:"",html:`<span class="pin ${cls}">${txt}</span>`,iconSize:[24,24],iconAnchor:[12,12]});
 if(dep)L.marker([DEPOT.lat,DEPOT.lon],{icon:ic("depot","D"),title:"Dépôt"}).addTo(map);
 if(dep)L.circle([DEPOT.lat,DEPOT.lon],{radius:o.rayon*1000,color:"#0f6b4f",weight:1,fillOpacity:.03,interactive:false}).addTo(map);
 DECH.filter(aPos).forEach(d=>L.marker([d.lat,d.lon],{icon:ic("dech","Dé"),title:d.nom+" (déjà dans la liste)"}).addTo(map).on("click",()=>{S.form={...d};S.panel="dech";S.confirm=false;render()}));
 candidats(o).filter(x=>!dejaConnue(x)).forEach(x=>{const m=L.marker([x.lat,x.lon],{icon:ic(o.sel.has(x.osm)?"ok":x.trouve?"osm trouve":"osm",o.sel.has(x.osm)?"✓":"+"),title:x.nom,zIndexOffset:x.trouve?500:0}).addTo(map);
  m.on("click",()=>{o.sel.has(x.osm)?o.sel.delete(x.osm):o.sel.add(x.osm);render()})});
 const tr=(o.trouves||[]).filter(aPos);
 if(o.vue)map.setView(o.vue.c,o.vue.z,{animate:false});
 else if(tr.length)map.fitBounds(L.latLngBounds([...tr.map(x=>[x.lat,x.lon]),...(dep?[[DEPOT.lat,DEPOT.lon]]:[])]),{padding:[30,30],maxZoom:14});
 else if(dep)map.fitBounds(L.latLng(DEPOT.lat,DEPOT.lon).toBounds(o.rayon*2000),{padding:[8,8]});else map.setView([46.6,2.4],5);
 map.on("moveend",()=>{o.vue={c:map.getCenter(),z:map.getZoom()}})}
async function chercherLieu(q){const o=S.dosm;if(!o)return;o.q=q=q.trim();if(!q){o.trouves=[];o.qEtat="";o.vue=null;render();return}
 o.qEtat="charge";render();const l=await chercherLieux(q);if(S.dosm!==o)return;
 o.trouves=l.filter(aPos).map(lieuVersDech);o.qEtat=o.trouves.length?"ok":"vide";o.vue=null;render()}
async function chargerOsm(){const o=S.dosm;if(!o||!aPos(DEPOT))return;o.etat="charge";o.vue=null;render();
 try{o.liste=await chercherDechOsm(o.rayon);o.etat="ok"}catch(e){o.etat="err";o.err=e.message;o.liste=[]}if(S.dosm===o)render()}

/** Enregistre des déchetteries (adresse ou position complétée) et les propose aux fiches qui n'en ont pas. */
async function ajouterDech(liste){let n=0;const out=[];
 for(const x of liste){S.lecture=`Ajout des déchetteries… ${++n}/${liste.length}`;
  const d={id:uid(),nom:x.nom,adr:x.adr||"",cp:x.cp||"",ville:x.ville||"",tel:x.tel||"",horaires:x.horaires||"",infos:x.infos||"",lat:x.lat??null,lon:x.lon??null};
  if(!aPos(d))await placerFiche(d,true);
  else if(!d.adr||!d.ville){const a=await adresseInverse(d).catch(()=>null);if(a){d.adr=d.adr||a.rue;d.cp=d.cp||a.cp;d.ville=d.ville||a.ville;if(d.nom==="Déchetterie"&&d.ville)d.nom="Déchetterie de "+d.ville}}
  out.push(d)}
 S.lecture="";await sauverPlusieurs("dechetteries",out);DECH.push(...out);DECH.sort((a,b)=>a.nom.localeCompare(b.nom,"fr"));
 const sans=F.filter(f=>!f.dech&&aPos(f));sans.forEach(f=>f.dech=nearestDech(f));await sauverPlusieurs("fiches",sans);
 const ko=out.filter(d=>!aPos(d)).length;return{n:out.length,ko}}

async function actionDech(a,el){
 switch(a){
  case "dOsm":if(S.dosm){S.dosm=null;render();return true}S.dimp=null;S.dosm={rayon:20,sel:new Set(),liste:[],trouves:[],q:"",etat:""};render();chargerOsm();return true;
  case "dCompleter":{const x=candidats(S.dosm||{}).find(c=>c.osm===el.dataset.k);if(!x)return true;
   const f={id:uid(),nom:x.nom,adr:x.adr,cp:x.cp,ville:x.ville,tel:x.tel,horaires:x.horaires,infos:x.infos,lat:x.lat,lon:x.lon};
   if(!f.adr||!f.ville){const r=await adresseInverse(f).catch(()=>null);if(r){f.adr=f.adr||r.rue;f.cp=f.cp||r.cp;f.ville=f.ville||r.ville;if(f.nom==="Déchetterie"&&f.ville)f.nom="Déchetterie de "+f.ville}}
   f._base={adr:f.adr,cp:f.cp,ville:f.ville};S.form=f;S.panel="dech";S.confirm=false;render();return true}
  case "dOsmCharger":chargerOsm();return true;
  case "dImpNon":S.dimp=null;render();return true;
  case "dImpOui":{if(lectureSeule())return true;const l=S.dimp.rows.filter(o=>!dejaConnue(o));
   await enr(async()=>{const r=await ajouterDech(l);S.dimp=null;Suivi.evenement("dechetteries_importees",{n:r.n});if(r.ko)toast(`${r.ko} adresse${r.ko>1?"s":""} introuvable${r.ko>1?"s":""} : corrigez-les dans la liste.`,5000)},`${l.length} déchetterie${l.length>1?"s":""} ajoutée${l.length>1?"s":""}`);return true}
  case "dOsmAjout":{if(lectureSeule())return true;const o=S.dosm,l=candidats(o).filter(x=>o.sel.has(x.osm)&&!dejaConnue(x));if(!l.length)return true;
   await enr(async()=>{await ajouterDech(l);o.sel.clear();Suivi.evenement("dechetteries_carte",{n:l.length})},`${l.length} déchetterie${l.length>1?"s":""} ajoutée${l.length>1?"s":""}`);return true}
 }
 return false}
document.addEventListener("submit",e=>{if(e.target.id!=="dChercheF")return;e.preventDefault();chercherLieu($("#dCherche").value)});
document.addEventListener("change",async e=>{const t=e.target;
 if(t.dataset&&t.dataset.osm!==undefined&&S.dosm){t.checked?S.dosm.sel.add(t.dataset.osm):S.dosm.sel.delete(t.dataset.osm);render();return}
 if(t.id==="dRayon"&&S.dosm){S.dosm.rayon=+t.value;chargerOsm();return}
 if(t.id==="dxIn"&&t.files.length){if(lectureSeule())return;const f=t.files[0];t.value="";
  try{const tab=await lireTableau(f);S.dosm=null;S.dimp={nom:tab.nom,rows:lignesVersDech(tab)};render()}catch(err){toast("Fichier illisible : "+err.message,4500)}}});
