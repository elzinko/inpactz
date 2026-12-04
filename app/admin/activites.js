/* Ordre des étapes à la main (glisser-déposer), types d'intervention, photos de preuve et bilan mensuel. */

/* ---------- glisser-déposer des étapes (souris et doigt) ----------
   On attrape la poignée ⠿ d'une étape ; la ligne suit le pointeur et les autres se décalent.
   Au lâcher, l'ordre devient « choisi à la main » et l'itinéraire est retracé. */
(()=>{let g=null;
 const lignes=ol=>[...ol.querySelectorAll("li[data-etape]")];
 document.addEventListener("pointerdown",e=>{const h=e.target.closest(".poignee");if(!h||!S.td||e.button>0)return;
  const li=h.closest("li[data-etape]"),ol=li&&li.closest("ol[data-glisse]");if(!ol)return;e.preventDefault();
  const r=li.getBoundingClientRect();g={li,ol,y0:e.clientY,dy:0,h:r.height,avant:lignes(ol).map(x=>x.dataset.etape)};
  li.classList.add("glisse");document.body.classList.add("glisse-en-cours");try{h.setPointerCapture(e.pointerId)}catch(_){}});
 document.addEventListener("pointermove",e=>{if(!g)return;e.preventDefault();
  const {li,ol}=g;li.style.transform=`translateY(${e.clientY-g.y0}px)`;
  // Échange avec la voisine dès que le pointeur dépasse son milieu.
  const ls=lignes(ol),i=ls.indexOf(li);
  const prev=ls[i-1],next=ls[i+1];
  if(next){const r=next.getBoundingClientRect();if(e.clientY>r.top+r.height/2){next.after(li);g.y0+=r.height;li.style.transform=`translateY(${e.clientY-g.y0}px)`;return}}
  if(prev){const r=prev.getBoundingClientRect();if(e.clientY<r.top+r.height/2){prev.before(li);g.y0-=r.height;li.style.transform=`translateY(${e.clientY-g.y0}px)`}}
  // Fait défiler la page près des bords (écran de téléphone).
  if(e.clientY<60)scrollBy(0,-12);else if(e.clientY>innerHeight-60)scrollBy(0,12)},{passive:false});
 const fin=()=>{if(!g)return;const {li,ol,avant}=g;g=null;li.classList.remove("glisse");li.style.transform="";document.body.classList.remove("glisse-en-cours");
  const apres=lignes(ol).map(x=>x.dataset.etape);if(apres.join()===avant.join()||!S.td)return;
  const d=S.td;d.ord=apres;d.manuel=true;recalculer();const y=scrollY;render();scrollTo({top:y})};
 document.addEventListener("pointerup",fin);document.addEventListener("pointercancel",fin);
})();

/* ---------- types d'intervention : éditeur (Compte) ----------
   Nom, couleur, durée sur place. Un type archivé n'est plus proposé mais reste sur les fiches et tournées existantes. */
const COULEURS=["#2f6fdf","#1f9d6b","#e0832f","#c2410c","#8b5cf6","#db2777","#0891b2","#6b7280"];
const typesActifs=keep=>TYPES.filter(y=>!y.archive||y.id===keep);
const optionsTypes=(cur,vide="Aucun")=>`<option value="">${vide}</option>${typesActifs(cur).map(y=>`<option value="${y.id}" ${y.id===cur?"selected":""}>${esc(y.nom)}${y.archive?" (archivé)":""}</option>`).join("")}`;
function typesCarte(){const act=TYPES.filter(y=>!y.archive),arc=TYPES.filter(y=>y.archive);
 const ligne=y=>`<li><button class="tyl" data-type="${y.id}">${typeChip(y.id,true)}<span class="grow"><b>${esc(y.nom)}</b>${y.descr?`<br><span class="small muted">${esc(y.descr)}</span>`:""}</span><span class="small muted mono nw">${y.duree} min</span></button></li>`;
 return `<div class="card" id="types"><div class="between"><h3>Types d'intervention</h3><button class="btn sm" data-act="newType" ${BASE_0012?"":"disabled"}>${I.plus}Ajouter</button></div>
 <p class="small muted">Chaque fiche et chaque tournée peut avoir un type. La durée sur place sert à estimer les heures de passage.</p>
 ${!BASE_0012?`<p class="note">La base doit être mise à jour pour enregistrer les types d'intervention.</p>`:act.length?`<ul class="tylist">${act.map(ligne).join("")}</ul>`:`<p class="small">Aucun type pour l'instant.</p>`}
 ${arc.length?`<details class="small"><summary>Archivés (${arc.length})</summary><ul class="tylist">${arc.map(ligne).join("")}</ul></details>`:""}</div>`}
function typePanel(){const y=S.form,neu=!TY(y.id),nf=F.filter(f=>f.type_id===y.id).length,nt=TOURS.filter(t=>t.type===y.id).length;
 return `<div class="scrim" data-act="closePanel"></div><aside class="panel" role="dialog" aria-modal="true" aria-label="Type d'intervention">
 <div class="ph"><h2 class="grow">${neu?"Nouveau type":esc(y.nom)}</h2><button class="btn ghost" data-act="closePanel" aria-label="Fermer">${I.x}</button></div>
 <div class="pb"><div class="card"><label class="f">Nom<input type="text" id="y-nom" value="${esc(y.nom)}" placeholder="ex. Collecte, Livraison, Enlèvement"></label>
  <label class="f">Description<input type="text" id="y-descr" value="${esc(y.descr)}" placeholder="facultatif"></label>
  <label class="f">Durée sur place à chaque arrêt (minutes)<input type="number" id="y-duree" min="0" max="600" step="1" inputmode="numeric" value="${esc(y.duree)}"></label>
  <div class="f"><span>Couleur</span><div class="coul">${COULEURS.map(c=>`<button type="button" data-act="yCoul" data-c="${c}" style="--c:${c}" aria-label="Couleur ${c}" aria-pressed="${y.couleur===c}"></button>`).join("")}<input type="color" id="y-couleur" value="${esc(y.couleur)}" aria-label="Autre couleur"></div></div></div>
  ${editeurChamps(y.champs||[])}
  ${neu?"":`<p class="small muted">Utilisé par ${nf} fiche${nf>1?"s":""} et ${nt} tournée${nt>1?"s":""}.${y.archive?" Archivé : il n'est plus proposé.":""}</p>`}</div>
 <div class="pf">${neu?"":`<button class="btn ghost" data-act="archType">${y.archive?"Réactiver":"Archiver"}</button>`}<span class="sp"></span><button class="btn" data-act="closePanel">Annuler</button><button class="btn pri" data-act="saveType">Enregistrer</button></div></aside>`}
/* Champs du type : une ligne par champ (intitulé, nature, qui le remplit, choix possibles ou unité). */
function editeurChamps(cs){const opt=(l,v)=>l.map(([k,t])=>`<option value="${k}" ${k===v?"selected":""}>${t}</option>`).join("");
 return `<div class="card"><div class="between"><h3>Champs de la fiche</h3><span class="row"><button class="btn sm" data-act="ycVol" title="Un champ en m³ par catégorie de déchets, rempli par le chauffeur à chaque passage">${I.plus}Volumes de déchets</button><button class="btn sm" data-act="ycAdd">${I.plus}Ajouter un champ</button></span></div>
 <p class="small muted">En plus du nom, de l'adresse, du téléphone, de l'e-mail et de la remarque, communs à toutes les fiches.</p>
 ${cs.length?`<ol class="champs">${cs.map((c,k)=>`<li><div class="grid2"><label class="f">Intitulé<input type="text" id="yc-lib-${k}" value="${esc(c.libelle)}" placeholder="ex. Volume estimé"></label>
  <label class="f">Nature<select id="yc-type-${k}" data-yc="${k}">${opt(TYPES_CHAMP,c.type)}</select></label></div>
  ${c.type==="choix"||c.type==="multiple"?`<label class="f">Choix possibles, séparés par des virgules<input type="text" id="yc-opt-${k}" value="${esc((c.options||[]).join(", "))}" placeholder="ex. Maison, Immeuble, Garage"></label>`:""}
  ${c.type==="nombre"?`<div class="grid2"><label class="f">Unité<input type="text" id="yc-unite-${k}" value="${esc(c.unite||"")}" placeholder="ex. m³, €, kg"></label>
  <label class="f">Catégorie de la fiche de synthèse<input type="text" id="yc-cat-${k}" value="${esc(c.categorie||"")}" placeholder="ex. Incinérables, Gravats" list="cats-synth"></label></div>`:""}
  <div class="between"><label class="f">Qui<select id="yc-qui-${k}">${opt(QUI_CHAMP,c.qui||"bureau")}</select></label>
  <span class="row" style="gap:2px;flex-wrap:nowrap;align-self:flex-end"><button class="btn ghost sm" data-act="ycMv" data-k="${k}" data-n="-1" aria-label="Monter" ${k?"":"disabled"}>▲</button><button class="btn ghost sm" data-act="ycMv" data-k="${k}" data-n="1" aria-label="Descendre" ${k<cs.length-1?"":"disabled"}>▼</button><button class="btn ghost sm danger" data-act="ycDel" data-k="${k}" aria-label="Retirer ce champ">${I.trash}</button></span></div>
  <details class="small"><summary>Lecture des photos</summary><label class="f">Autres intitulés sur les documents, séparés par des virgules<input type="text" id="yc-alias-${k}" value="${esc(c.alias||"")}" placeholder="ex. Vol., Volume"></label></details></li>`).join("")}</ol>`:`<p class="small">Aucun champ particulier.</p>`}</div>`}
const listeOptions=s=>[...new Set(String(s||"").split(/[,;\n]/).map(x=>x.trim()).filter(Boolean))];
function lireChampsType(){const cs=S.form.champs||[];cs.forEach((c,k)=>{const v=id=>$(`#yc-${id}-${k}`);if(!v("lib"))return;
  c.libelle=v("lib").value.trim();c.type=v("type").value;c.qui=v("qui").value;c.alias=v("alias").value.trim();
  if(v("opt"))c.options=listeOptions(v("opt").value);if(v("unite"))c.unite=v("unite").value.trim();if(v("cat"))c.categorie=v("cat").value.trim()});return cs}
function lireType(){lireChampsType();const y=S.form;y.nom=$("#y-nom").value.trim();y.descr=$("#y-descr").value.trim();y.duree=Math.max(0,Math.min(600,Math.round(+$("#y-duree").value||0)));y.couleur=$("#y-couleur").value||y.couleur}
async function enregistrerType(y,msg){await enr(async()=>{await sauver("types_intervention",y);const ex=TY(y.id);if(ex)Object.assign(ex,y);else TYPES.push({...y});S.panel=null},msg)}
async function actionActivites(a,el){
 if(await actionModeles(a,el))return true;
 switch(a){
  case "newType":S.form={id:uid(),nom:"",descr:"",couleur:COULEURS[TYPES.length%COULEURS.length],duree:ARRET_MIN,archive:false,ordre:TYPES.length,champs:[]};S.panel="type";render();setTimeout(()=>$("#y-nom")?.focus(),0);return true;
  case "yCoul":lireType();S.form.couleur=el.dataset.c;render();return true;
  case "ycAdd":{lireType();const cs=S.form.champs=S.form.champs||[];cs.push({id:"c"+Math.random().toString(36).slice(2,8),libelle:"",type:"texte",qui:"bureau",options:[],unite:"",alias:""});render();setTimeout(()=>$(`#yc-lib-${cs.length-1}`)?.focus(),0);return true}
  case "ycVol":{lireType();const cs=S.form.champs=S.form.champs||[],deja=new Set(cs.map(c=>(c.categorie||"").toLowerCase()).filter(Boolean));
   const aj=categoriesDechets().filter(k=>!deja.has(k.toLowerCase()));
   aj.forEach(k=>cs.push({id:"v"+Math.random().toString(36).slice(2,8),libelle:k,type:"nombre",qui:"remplit",options:[],unite:"m³",alias:"",categorie:k}));
   toast(aj.length?`${aj.length} champ${aj.length>1?"s":""} de volume ajouté${aj.length>1?"s":""} : retirez ceux qui ne servent pas.`:"Toutes les catégories ont déjà leur champ.",4000);render();return true}
  case "ycDel":{lireType();S.form.champs.splice(+el.dataset.k,1);render();return true}
  case "ycMv":{lireType();const cs=S.form.champs,i=+el.dataset.k,j=i+(+el.dataset.n);if(j<0||j>=cs.length)return true;[cs[i],cs[j]]=[cs[j],cs[i]];render();return true}
  case "saveType":{lireType();const y=S.form;if(!y.nom){toast("Indiquez un nom.");return true}
   y.champs=(y.champs||[]).filter(c=>c.libelle);if(y.champs.some(c=>(c.type==="choix"||c.type==="multiple")&&!(c.options||[]).length)){toast("Indiquez les choix possibles de chaque liste.");return true}
   if(TYPES.some(x=>x.id!==y.id&&!x.archive&&x.nom.toLowerCase()===y.nom.toLowerCase())){toast("Un type porte déjà ce nom.");return true}
   await enregistrerType({...y},"Type enregistré");return true}
  case "bmois":{periodeBilan();if(S.bper==="sem"){S.bsem=addDays(S.bsem,7*(+el.dataset.n));render();return true}
   const x=new Date(S.bmois+"-15T12:00:00");x.setMonth(x.getMonth()+(+el.dataset.n));S.bmois=dateLocale(x).slice(0,7);render();return true}
  case "bper":{const p=periodeBilan();S.bper=el.dataset.p;if(S.bper==="sem"){const fin=p.fin<TODAY?p.fin:TODAY;S.bsem=S.bmois===TODAY.slice(0,7)?monday(TODAY):monday(fin)}else if(S.bmois!==p.deb.slice(0,7)&&S.bmois!==p.fin.slice(0,7))S.bmois=addDays(p.deb,3).slice(0,7);render();return true}
  case "bilanCsv":bilanCsv();return true;
  case "voirPreuve":ouvrirPreuve(el.dataset.t,el.dataset.a);return true;
  case "archType":{lireType();const y={...S.form,archive:!S.form.archive};await enregistrerType(y,y.archive?"Type archivé : il reste sur les fiches et tournées existantes":"Type réactivé");return true}
 }
 return false}
document.addEventListener("click",e=>{const b=e.target.closest("[data-type]");if(!b||!COMPTE)return;const y=TY(b.dataset.type);S.form={...y,champs:JSON.parse(JSON.stringify(y.champs||[]))};S.panel="type";render()});
// Nature d'un champ changée : afficher les choix ou l'unité.
document.addEventListener("change",e=>{if(e.target.dataset.yc!=null&&S.panel==="type"){lireType();render()}});

/* ---------- champs du type sur la fiche (bureau) ---------- */
function carteChamps(f){const tous=champsDe(f.type_id),cs=tous.filter(c=>c.qui!=="remplit"),nr=tous.length-cs.length;if(!tous.length)return"";const d=f.donnees||{};
 return `<div class="card" id="champs-fiche"><h3>${esc(TY(f.type_id).nom)}</h3>${nr?`<p class="small muted">${nr} champ${nr>1?"s":""} rempli${nr>1?"s":""} par le chauffeur à chaque passage : voir l'historique des tournées.</p>`:""}<div class="grid2 champs-f">${cs.map(c=>`<div class="${c.type==="long"||c.type==="multiple"?"pleine":""}">${saisieChamp(c,d[c.id],"px-")}${c.qui==="voit"?`<span class="small muted">Montré au chauffeur</span>`:""}</div>`).join("")}</div></div>`}
function lireChampsFiche(f){const cs=champsDe(f.type_id).filter(c=>c.qui!=="remplit");if(!cs.length||!document.getElementById("champs-fiche"))return;const d={...(f.donnees||{})};
 cs.forEach(c=>{const v=lireChamp(c,"px-");if(v===undefined)return;if(vide(v))delete d[c.id];else d[c.id]=v});f.donnees=d}

/* ---------- photos de preuve (prises par le chauffeur) ---------- */
const preuveDe=(tid,arret)=>tid&&PREUVES.find(p=>p.tournee_id===tid&&p.arret===arret);
const boutonPreuve=(tid,arret)=>{const p=preuveDe(tid,arret);return p?`<button class="btn ghost sm" data-act="voirPreuve" data-t="${tid}" data-a="${esc(arret)}" title="Photo prise le ${new Date(p.prise_le).toLocaleString("fr-FR")}" aria-label="Voir la photo de preuve">${I.cam}</button>`:""};
function preuvePanel(){const p=S.form,g=G(p.arret),t=T(p.tournee_id);
 return `<div class="scrim" data-act="closePanel"></div><aside class="panel" role="dialog" aria-modal="true" aria-label="Photo de preuve">
 <div class="ph"><div class="grow"><h2>Photo de preuve</h2><span class="small muted">${esc(g?(g.isDech?g.nom:fullName(g)):"")}${t?" · "+esc(tName(t))+" · "+fdate(t.date):""}</span></div><button class="btn ghost" data-act="closePanel" aria-label="Fermer">${I.x}</button></div>
 <div class="pb"><p class="small">Prise le <b>${new Date(p.prise_le).toLocaleString("fr-FR",{weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"})}</b>${t?" par "+esc(CHn(t.ch)):""}.</p>
  ${p.image?`<img class="preuve-img" src="${esc(p.image)}" alt="Photo de preuve">`:p.erreur?`<p class="note">${esc(p.erreur)}</p>`:`<div class="empty">Chargement de la photo…</div>`}
  ${p.image?`<a class="btn sm" style="align-self:flex-start" href="${esc(p.image)}" download="preuve-${esc((t&&t.date)||"")}-${esc(g&&!g.isDech?g.nom:"arret")}.jpg">${I.dl}Télécharger</a>`:""}</div></aside>`}
async function ouvrirPreuve(tid,arret){const m=preuveDe(tid,arret);if(!m)return;S.form={...m};S.panel="preuve";render();
 try{const {data,error}=await sb.from("preuves").select("image").eq("tournee_id",tid).eq("arret",arret);if(error)throw error;
  if(S.panel==="preuve"&&S.form.id===m.id){S.form.image=data&&data[0]&&data[0].image;if(!S.form.image)S.form.erreur="Photo introuvable.";render()}}
 catch(e){if(S.panel==="preuve"){S.form.erreur=messageErreur(e);render()}}}

/* ---------- bilan mensuel ----------
   Tournées datées du mois : kilomètres et temps (itinéraire enregistré, sinon estimation), arrêts faits,
   CO2 émis (estimation selon le gabarit du camion), kilomètres économisés par l'ordre calculé, photos de preuve,
   et totaux des champs « nombre » des types (ex. volumes enlevés). */
I.chart=sv('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-6"/>');
// Facteurs d'émission indicatifs (kg CO2 par km, gazole) : utilitaire jusqu'à 3,5 t, porteur au-delà.
const CO2_KM={leger:.27,lourd:.75};
const co2Km=t=>{const v=vehicule(t.cam)||{};return(v.type==="poids_lourd"||(+v.poids||0)>3.5)?CO2_KM.lourd:CO2_KM.leger};
/** Distance à vol d'oiseau (× 1,3) d'un ordre : sert à comparer l'ordre saisi et l'ordre calculé. */
const kmVol=(ids,dech)=>{const p=[DEPOT,...ids.map(G).filter(aPos),...(dech&&D(dech)&&aPos(D(dech))?[D(dech)]:[]),DEPOT].filter(aPos);let s=0;for(let i=0;i<p.length-1;i++)s+=hav(p[i],p[i+1]);return s};
const gainOrdre=(saisi,ordre,dech)=>Math.max(0,Math.round((kmVol(saisi,dech)-kmVol(ordre,dech))*10)/10);
const moisLong=m=>new Date(m+"-15T12:00:00").toLocaleDateString("fr-FR",{month:"long",year:"numeric"});
/** Période du bilan : mois (AAAA-MM) ou semaine (lundi AAAA-MM-JJ). */
function periodeBilan(){if(!S.bper)S.bper="mois";if(!S.bmois)S.bmois=TODAY.slice(0,7);if(!S.bsem)S.bsem=monday(TODAY);
 if(S.bper==="sem"){const deb=S.bsem,fin=addDays(deb,6);
  return{deb,fin,cle:deb,titre:`Semaine du ${new Date(deb+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"long"})} au ${new Date(fin+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})}`,court:`semaine du ${fdate(deb)}`,dernier:deb>=monday(TODAY)}}
 const m=S.bmois,x=new Date(m+"-01T12:00:00");x.setMonth(x.getMonth()+1);x.setDate(0);
 return{deb:m+"-01",fin:dateLocale(x),cle:m,titre:moisLong(m),court:moisLong(m),dernier:m>=TODAY.slice(0,7)}}
const toursPeriode=p=>TOURS.filter(t=>t.date&&t.date>=p.deb&&t.date<=p.fin);
/** Temps d'une tournée : réel (départ et retour pointés par le chauffeur), sinon estimé d'après l'itinéraire. */
const tempsTournee=t=>{const r=tempsReel(t);return r!=null?{min:r,reel:true}:{min:duree(seqFaite(t),t),reel:false}};
/** Kilomètres d'une tournée : relevés au compteur, sinon estimés sur les étapes parcourues (sans celles où le chauffeur n'est pas allé). */
const kmTournee=t=>{const r=kmReel(t);return r!=null?{km:r,reel:true}:{km:km(seqFaite(t)),reel:false}};
function bilanPeriode(p){const ts=toursPeriode(p),pr=new Set(ts.map(t=>t.id));
 const r={tours:ts.length,finies:0,ok:0,ko:0,sautes:0,arrets:0,km:0,min:0,reels:0,kmReels:0,co2:0,gain:0,gainCo2:0,photos:PREUVES.filter(x=>pr.has(x.tournee_id)).length,ch:{},ty:{},cam:{}};
 const ligne=(o,k,nom)=>o[k]=o[k]||{nom,tours:0,ok:0,ko:0,sautes:0,km:0,min:0,reels:0,kmReels:0,co2:0,sommes:{}};
 ts.forEach(t=>{const kt=kmTournee(t),km_=kt.km,tp=tempsTournee(t),mn=tp.min,f=co2Km(t),ok=t.ids.filter(i=>t.st[i]==="ok"),ko=t.ids.filter(i=>t.st[i]==="ko"),sa=t.ids.filter(i=>t.st[i]==="saute").length;
  r.km+=km_;r.min+=mn;if(tp.reel)r.reels++;if(kt.reel)r.kmReels++;r.sautes+=sa;r.co2+=km_*f;r.ok+=ok.length;r.ko+=ko.length;r.arrets+=t.ids.length;if(statut(t)[0]==="Terminée")r.finies++;
  if(t.gain){r.gain+=t.gain;r.gainCo2+=t.gain*f}
  [[r.ch,t.ch||"-",CHn(t.ch)],[r.cam,t.cam||"-",CAMn(t.cam)]].forEach(([o,k,n])=>{const l=ligne(o,k,n);l.tours++;l.ok+=ok.length;l.ko+=ko.length;l.sautes+=sa;l.km+=km_;l.min+=mn;if(tp.reel)l.reels++;if(kt.reel)l.kmReels++;l.co2+=km_*f});
  // Par type : celui de la fiche, sinon celui de la tournée. Les champs « nombre » sont additionnés sur les arrêts faits.
  t.ids.forEach(i=>{const g=G(i);if(!g)return;const y=TY(g.type_id)||TY(t.type),l=ligne(r.ty,y?y.id:"-",y?y.nom:"Sans type");
   if(t.st[i]==="ok"){l.ok++;const dv=valeurs(t,i);if(y)(y.champs||[]).filter(c=>c.type==="nombre").forEach(c=>{const v=+dv[c.id];if(Number.isFinite(v)&&!vide(dv[c.id])){const e=l.sommes[c.id]=l.sommes[c.id]||{lib:c.libelle,unite:c.unite||"",v:0};e.v+=v}})}
   else if(t.st[i]==="ko")l.ko++;else if(t.st[i]==="saute")l.sautes++});
  new Set(t.ids.map(i=>{const g=G(i),y=g&&(TY(g.type_id)||TY(t.type));return y?y.id:"-"})).forEach(k=>{if(r.ty[k])r.ty[k].tours++})});
 return r}
const bilanMois=m=>{const x=new Date(m+"-01T12:00:00");x.setMonth(x.getMonth()+1);x.setDate(0);return bilanPeriode({deb:m+"-01",fin:dateLocale(x)})};
const detailReels=(n,tot,quoi="temps")=>!tot?"":n===tot?(quoi==="km"?"au compteur":"temps réels"):n?`${n} sur ${tot} ${quoi==="km"?"au compteur":"en temps réel"}, le reste estimé`:"estimé";
function bilan(){const p=periodeBilan(),r=bilanPeriode(p),kg=x=>x>=1000?nb(x/1000)+" t":Math.round(x)+" kg";
 const tab=(titre,o,col)=>{const ls=Object.values(o).sort((a,b)=>b.ok-a.ok||b.tours-a.tours);if(!ls.length)return"";
  return `<div class="card"><h3>${titre}</h3><div class="tblw"><table class="dt"><thead><tr><th></th><th>Tournées</th><th>Arrêts faits</th><th>Pas faits</th><th class="hm">Pas allé</th>${col?`<th>km</th><th>Temps</th><th class="hm">Moy. / tournée</th><th class="hm">CO2</th>`:"<th>Totaux</th>"}</tr></thead>
  <tbody>${ls.map(l=>`<tr style="cursor:default"><td><b>${esc(l.nom)}</b></td><td class="mono">${l.tours}</td><td class="mono">${l.ok}</td><td class="mono">${l.ko}</td><td class="hm mono">${l.sautes}</td>${col?`<td class="nw"><span class="mono">${nb(l.km)}</span><br><span class="small muted">${detailReels(l.kmReels,l.tours,"km")}</span></td><td class="nw"><span class="mono">${fdur(l.min)}</span><br><span class="small muted">${detailReels(l.reels,l.tours)}</span></td><td class="hm mono nw">${nb(l.km/l.tours)} km · ${fdur(Math.round(l.min/l.tours))}</td><td class="hm mono nw">${kg(l.co2)}</td>`:`<td class="small">${Object.values(l.sommes).map(e=>`${esc(e.lib)} : <b>${nb(e.v)}${e.unite?" "+esc(e.unite):""}</b>`).join("<br>")||'<span class="muted">—</span>'}</td>`}</tr>`).join("")}</tbody></table></div></div>`};
 return `<div class="head"><div><h2>Bilan</h2><p class="lead small">Tournées datées de la période. Kilomètres relevés au compteur du camion, sinon estimés d'après l'itinéraire (sans les étapes où le chauffeur n'est pas allé). Temps réel quand le chauffeur a pointé son départ et son retour au dépôt, sinon estimé. CO2 estimé selon le gabarit du camion.</p></div>
 <div class="row"><div class="seg" role="group" aria-label="Période"><button data-act="bper" data-p="mois" aria-pressed="${S.bper==="mois"}">Mois</button><button data-act="bper" data-p="sem" aria-pressed="${S.bper==="sem"}">Semaine</button></div>
 <button class="btn sm" data-act="bmois" data-n="-1" aria-label="Période précédente">${I.prev}</button><b class="bmois">${esc(p.titre)}</b><button class="btn sm" data-act="bmois" data-n="1" aria-label="Période suivante" ${p.dernier?"disabled":""}>${I.next}</button><button class="btn sm" data-act="bilanCsv" ${r.tours?"":"disabled"}>${I.dl}Exporter (CSV)</button></div></div>
 ${r.tours?`<div class="card"><div class="stats bstats">
  <div class="stat"><b>${r.tours}</b><span>Tournées${r.finies?` · ${r.finies} terminée${r.finies>1?"s":""}`:""}</span></div>
  <div class="stat"><b>${r.ok}</b><span>Arrêts faits${r.ko?` · ${r.ko} pas faits`:""}${r.sautes?` · ${r.sautes} pas allé${r.sautes>1?"s":""}`:""}</span></div>
  <div class="stat"><b>${nb(r.km)}</b><span>km parcourus · ${detailReels(r.kmReels,r.tours,"km")}</span></div>
  <div class="stat"><b>${fdur(r.min)}</b><span>Temps de tournée · ${detailReels(r.reels,r.tours)}</span></div>
  <div class="stat"><b>${kg(r.co2)}</b><span>CO2 émis (estimé)</span></div>
  <div class="stat"><b>${nb(r.gain)} km</b><span>Économisés par l'ordre calculé${r.gainCo2?` · ${kg(r.gainCo2)} de CO2 évités`:""}</span></div>
  <div class="stat"><b>${r.photos}</b><span>Photos de preuve</span></div></div>
  <p class="small muted">Kilomètres économisés : écart entre l'ordre de saisie des clients et l'ordre calculé, à vol d'oiseau, enregistré à chaque calcul de tournée. Facteurs CO2 indicatifs : ${String(CO2_KM.leger).replace(".",",")} kg/km (utilitaire), ${String(CO2_KM.lourd).replace(".",",")} kg/km (porteur).</p></div>
  ${tab("Par chauffeur",r.ch,true)}${tab("Par camion",r.cam,true)}${tab("Par type d'intervention",r.ty,false)}${carteFiches(p)}`
 :`<div class="empty">Aucune tournée datée sur la période (${esc(p.court)}).</div>`}`}
function bilanCsv(){const p=periodeBilan(),ts=toursPeriode(p).sort((a,b)=>a.date.localeCompare(b.date));
 const q=v=>{const x=String(v??"");return/[;"\n]/.test(x)?`"${x.replace(/"/g,'""')}"`:x},n=v=>String(Math.round(v*10)/10).replace(".",",");
 const l=[["Date","Tournée","Type","Chauffeur","Camion","Arrêts","Faits","Pas faits","Pas allé","km","km relevés","Compteur départ","Compteur retour","Minutes","Temps","Départ réel","Retour réel","CO2 kg","km économisés","Photos"]];
 ts.forEach(t=>{const kt=kmTournee(t),k=kt.km,tp=tempsTournee(t);l.push([t.date,tName(t),TY(t.type)?.nom||"",CHn(t.ch),CAMn(t.cam),t.ids.length,t.ids.filter(i=>t.st[i]==="ok").length,t.ids.filter(i=>t.st[i]==="ko").length,t.ids.filter(i=>t.st[i]==="saute").length,n(k),kt.reel?"compteur":"estimés",t.kmDep??"",t.kmRet??"",Math.round(tp.min),tp.reel?"réel":"estimé",t.parti?heureDe(t.parti):"",t.rentre?heureDe(t.rentre):"",n(k*co2Km(t)),n(t.gain||0),PREUVES.filter(x=>x.tournee_id===t.id).length])});
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["﻿"+l.map(r=>r.map(q).join(";")).join("\r\n")],{type:"text/csv"}));a.download=`bilan-${p.cle}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}

/* ---------- tournées types ----------
   Une tournée type est une tournée gardée comme modèle (colonne modele = son nom), jamais datée ni envoyée.
   « Lancer une tournée » en crée une copie neuve (mêmes clients, ordre, camion, équipe), que l'on date et ajuste. */
const nomModele=t=>t.modele||"Tournée type";
function boutonsModeles(){if(!MODELES.length)return"";
 return MODELES.map(m=>`<button class="fitem tadd" data-act="lancerModele" data-id="${m.id}" title="Crée une tournée ce jour d'après la tournée type">${I.route}<span>Lancer « ${esc(nomModele(m))} »</span></button>`).join("")}
function carteModeles(){if(!BASE_0012)return"";
 return `<div class="card"><div class="between"><h3>Tournées types</h3><button class="btn ghost sm" data-act="newModele">${I.plus}Nouvelle tournée type</button></div>
 ${MODELES.length?`<ul class="unp">${MODELES.map(m=>`<li><button class="go" data-modele="${m.id}">${typeChip(m.type,true)} <b>${esc(nomModele(m))}</b><span>${m.ids.length} client${m.ids.length>1?"s":""}${m.cam?" · "+esc(CAMn(m.cam)):""}${m.ch?" · "+esc(CHn(m.ch)):""}</span></button><button class="btn sm" data-act="lancerModele" data-id="${m.id}">${I.route}Lancer</button></li>`).join("")}</ul>`
 :`<p class="small muted">Une tournée que vous refaites souvent (mêmes points, même ordre) ? Gardez-la comme tournée type, puis relancez-la en un geste autant de fois que nécessaire.</p>`}</div>`}
async function enregistrerModele(d){const sel=F.filter(f=>d.sel.has(f.id)).map(f=>f.id);let ids=ordreCourant(d,sel);const cle=sel.slice().sort().join()+"|"+d.dech+"|"+d.cam;
 if(MODELES.some(m=>m.id!==d.id&&m.modele.toLowerCase()===d.modele.toLowerCase())){toast("Une tournée type porte déjà ce nom.");return}
 await enr(async()=>{let trace=d.trace||[];
  if(horsLigne())trace=[];else if(d.cle!==cle||!trace.length){if(d.manuel)trace=await tracerOrdre(ids,d.dech,d.cam);else{const r=await calculerTournee(sel,d.dech,d.cam);ids=r.ordre;trace=r.trace}}
  const ex=d.id&&MODELES.find(m=>m.id===d.id);
  const n={...(ex||{id:uid()}),st:{},i:0,imp:null,nom:"",modele:d.modele,type:d.type||"",depart:d.depart||"",gain:null,cam:d.cam,date:"",ch:d.ch,eq:d.eq,dech:d.dech,ids,trace,envoyee:false,prog:""};
  await sauver("tournees",n);if(ex)Object.assign(ex,n);else MODELES.push(n);MODELES.sort((a,b)=>a.modele.localeCompare(b.modele,"fr"));
  S.view="tournees";S.back=null;S.td=null;Suivi.evenement("tournee_type_enregistree",{arrets:ids.length})},"Tournée type enregistrée");scrollTo({top:0})}
function lancerModele(m){const pl=S.view==="planning";
 S.td={id:null,nom:"",modele:"",estModele:false,depuis:nomModele(m),type:m.type||"",depart:m.depart||"",cam:m.cam||"",date:pl?S.pday:"",ch:m.ch||"",eq:[...(m.eq||[])],dech:m.dech||"",dechAuto:false,
  sel:new Set(m.ids.filter(G)),ord:m.ids.filter(G),trace:m.trace,manuel:true,cle:m.ids.filter(G).slice().sort().join()+"|"+(m.dech||"")+"|"+(m.cam||"")+"|"+m.ids.filter(G).join()};
 S.back=pl?"planning":"tournees";S.tpq="";S.tpy="";S.view="tedit";S.panel=null;render();scrollTo({top:0});
 toast(pl?`Tournée prête pour le ${fdate(S.pday)} : vérifiez puis enregistrez`:"Tournée prête : choisissez le jour puis enregistrez",4000)}
async function actionModeles(a,el){
 switch(a){
  case "voirSynth":readTd();S.synthId=el.dataset.id;S.synthBack=S.back;S.view="synthese";render();scrollTo({top:0});return true;
  case "synthRetour":{const t=T(S.synthId);S.view=S.synthBack||"tournees";if(t){openTourEditor(t);S.back=S.synthBack||"tournees"}render();scrollTo({top:0});return true}
  case "imprimer":window.print();return true;
  case "lancerModele":{if(S.view==="tedit"&&S.td&&S.td.estModele)readTd();const m=MODELES.find(x=>x.id===el.dataset.id);if(!m)return true;
   if(S.view==="tedit")S.view="tournees";lancerModele(m);return true}
  case "versModele":{readTd();const d=S.td;S.td={...d,id:null,estModele:true,modele:"",depuis:"",date:"",sel:new Set(d.sel),ord:[...(d.ord||[])],trace:d.trace,manuel:true};S.back="tournees";render();scrollTo({top:0});setTimeout(()=>$("#td-modele")?.focus(),0);toast("Donnez-lui un nom puis enregistrez la tournée type",4000);return true}
  case "newModele":S.view="tournees";openTourEditor(null);Object.assign(S.td,{estModele:true,modele:"",date:""});render();scrollTo({top:0});setTimeout(()=>$("#td-modele")?.focus(),0);return true;
 }
 return false}

/* ---------- choix rapide du type ---------- */
// Fiche : un bouton par type actif (le type choisi est gardé dans un champ caché lu par readPanel).
const puceTypes=cur=>`<input type="hidden" id="p-type_id" value="${esc(cur)}"><div class="row typuces" role="radiogroup" aria-label="Type d'intervention">${typesActifs(cur).map(y=>`<button type="button" class="btn ghost sm${y.id===cur?" on":""}" role="radio" aria-checked="${y.id===cur}" data-act="ficheType" data-id="${y.id}">${typeChip(y.id,true)}${esc(y.nom)}</button>`).join("")}${cur?`<button type="button" class="btn ghost sm" data-act="ficheType" data-id="">Aucun</button>`:""}</div>`;
// Éditeur de tournée : clients filtrés par la recherche et le type, fiches du type de la tournée d'abord.
function listePick(d){const q=S.tpq.toLowerCase(),ty=S.tpy&&TY(S.tpy)?S.tpy:"";
 const l=F.filter(f=>(!q||(fullName(f)+" "+f.ville+" "+f.adr).toLowerCase().includes(q))&&(!ty||f.type_id===ty));
 if(d.type)l.sort((a,b)=>(b.type_id===d.type)-(a.type_id===d.type));return l}
function filtrePick(list,d){const ty=TYPES.filter(y=>!y.archive&&F.some(f=>f.type_id===y.id)),rest=list.filter(f=>!d.sel.has(f.id)).length;
 return `${ty.length>1?`<div class="row typuces">${ty.map(y=>`<button class="btn ghost sm${S.tpy===y.id?" on":""}" data-act="tpy" data-id="${y.id}" aria-pressed="${S.tpy===y.id}">${typeChip(y.id,true)}${esc(y.nom)}</button>`).join("")}</div>`:""}
 ${(S.tpq||S.tpy)&&rest?`<button class="btn sm" style="align-self:flex-start" data-act="pickAll">${I.plus}Ajouter les ${rest} client${rest>1?"s":""} affiché${rest>1?"s":""}</button>`:""}`}
document.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(!b||!COMPTE)return;const a=b.dataset.act;
 if(a==="ficheType"&&S.panel==="fiche"){readPanel();S.form.type_id=b.dataset.id;render()}
 else if(a==="tpy"&&S.td){readTd();S.tpy=S.tpy===b.dataset.id?"":b.dataset.id;const y=scrollY;render();scrollTo({top:y})}
 else if(a==="pickAll"&&S.td){readTd();const d=S.td;listePick(d).forEach(f=>d.sel.add(f.id));if(d.dechAuto)d.dech=proposeDech([...d.sel],d.date);recalculer();const y=scrollY;render();scrollTo({top:y})}});

/* ---------- fiche de synthèse de la tournée (bureau, imprimable) ----------
   Quantités par catégorie (champs « nombre » des types rangés dans une catégorie), autres totaux (ex. montants encaissés),
   équipe, horaires, kilomètres, détail de chaque intervention et remarque du chauffeur. */
const catsConnues=()=>[...new Set(TYPES.flatMap(y=>(y.champs||[]).map(c=>(c.categorie||"").trim()).filter(Boolean)))].sort((a,b)=>a.localeCompare(b,"fr"));
function syntheseAdmin(){const t=T(S.synthId);if(!t)return `<div class="empty">Tournée introuvable.</div>`;
 const s=synthese(t),tp=tempsTournee(t),kt=kmTournee(t),y=TY(t.type),dh=t.dech&&D(t.dech),hm=iso=>iso?heureDe(iso):"—";
 const ligne=(id,j)=>{const g=G(id);if(!g)return"";const st=t.st[id],cs=g.isDech?[]:champsDe(g.type_id||t.type),d=valeurs(t,id);
  const vals=cs.filter(c=>!vide(d[c.id])).map(c=>`<span class="nw">${esc(c.libelle)} : <b>${esc(valeurLisible(c,d[c.id]))}</b></span>`).join(" · ");
  return `<tr><td class="mono">${g.isDech?"Dé":j+1}</td><td><b>${esc(g.isDech?g.nom:fullName(g))}</b><br><span class="small muted">${esc(g.adr)}, ${esc(g.cp)} ${esc(g.ville)}</span></td>
   <td>${g.isDech?"Déchetterie":esc(TY(g.type_id)?.nom||y?.nom||"")}</td><td class="nw">${st?ST_LIB[st]:"Non traité"}${t.motifs[id]?`<br><span class="small">${esc(t.motifs[id])}</span>`:""}${preuveDe(t.id,id)?`<br><span class="small muted">Photo</span>`:""}</td><td class="small">${vals||'<span class="muted">—</span>'}</td></tr>`};
 return `<div class="row noprint" style="justify-content:space-between"><button class="btn ghost sm" style="padding-left:2px" data-act="synthRetour">← La tournée</button><button class="btn pri" data-act="imprimer">${I.dl}Imprimer ou enregistrer en PDF</button></div>
 <article class="synthese">
 <header class="between"><div><p class="small muted" style="margin:0">${esc(COMPTE.entreprise.nom)}</p><h2>Fiche de synthèse</h2><p style="margin:0"><b>${esc(tName(t))}</b>${y?` · ${esc(y.nom)}`:""} · ${t.date?new Date(t.date+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"}):"non datée"}</p></div><span class="chip ${statut(t)[1]}">${statut(t)[0]}</span></header>
 <div class="sgrid">
  <div><h3>Équipe</h3><p>${equipe(t).map(esc).join(", ")}<br>Camion : <b>${esc(CAMn(t.cam))}</b>${dh?`<br>Déchetterie : <b>${esc(dh.nom)}</b>`:""}</p></div>
  <div><h3>Horaires</h3><p>Départ prévu : ${t.depart||DEPART_DEFAUT}<br>Parti : <b>${hm(t.parti)}</b> · rentré : <b>${hm(t.rentre)}</b><br>Durée : <b>${fdur(tp.min)}</b> ${tp.reel?"(réelle)":"(estimée)"}</p></div>
  <div><h3>Kilomètres</h3><p>Compteur : ${t.kmDep!=null?nb(t.kmDep):"—"} → ${t.kmRet!=null?nb(t.kmRet):"—"}<br><b>${nb(kt.km)} km</b> ${kt.reel?"(au compteur)":"(estimés)"}</p></div>
  <div><h3>Étapes</h3><p>${s.faits.length} faite${s.faits.length>1?"s":""} · ${s.pasFaits.length} pas faite${s.pasFaits.length>1?"s":""} · ${s.sautes.length} pas allé${s.sautes.length>1?"s":""}${s.restants.length?` · ${s.restants.length} non traitée${s.restants.length>1?"s":""}`:""}</p></div>
 </div>
 <div class="sgrid deux"><div><h3>Ramassé</h3>${s.cats.length?`<table class="dt syn">${s.cats.map(e=>`<tr><th>${esc(e.lib)}</th><td class="mono">${valUnite(e)}</td></tr>`).join("")}</table>`:`<p class="small muted">Aucune quantité saisie. Rangez les champs « nombre » des types dans une catégorie (Compte, Types d'intervention).</p>`}</div>
  <div><h3>Autres totaux</h3>${s.autres.length?`<table class="dt syn">${s.autres.map(e=>`<tr><th>${esc(e.lib)}</th><td class="mono">${valUnite(e)}</td></tr>`).join("")}</table>`:`<p class="small muted">—</p>`}</div></div>
 <h3>Remarque du chauffeur</h3><p class="remarque">${t.remarque?esc(t.remarque).replace(/\n/g,"<br>"):'<span class="muted">Aucune remarque.</span>'}</p>
 <h3>Détail des interventions</h3>
 <div class="tblw"><table class="dt"><thead><tr><th>#</th><th>Client</th><th>Type</th><th>Statut</th><th>Saisies</th></tr></thead><tbody>${seq(t).map(ligne).join("")}</tbody></table></div>
 <p class="small muted">Édité le ${new Date().toLocaleString("fr-FR",{day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"})} avec Itinerez.</p>
 </article>`}
// Suggestions de catégories dans l'éditeur de type.
document.addEventListener("focusin",e=>{if(!/^yc-cat-/.test(e.target.id||""))return;let l=document.getElementById("cats-synth");if(!l){l=document.createElement("datalist");l.id="cats-synth";document.body.append(l)}
 l.innerHTML=[...new Set([...catsConnues(),"Incinérables","Non incinérables","Gravats et inertes","Végétaux","Métaux"])].map(c=>`<option value="${esc(c)}">`).join("")});

/* ---------- saisies de chaque passage (historique par client) ---------- */
const CATS_DEFAUT=["Incinérables","Non incinérables","Gravats et inertes","Végétaux","Métaux"];
const categoriesDechets=()=>{const v=new Map();[...catsConnues(),...CATS_DEFAUT].forEach(k=>{if(!v.has(k.toLowerCase()))v.set(k.toLowerCase(),k)});return[...v.values()]};
const champsRemplis=(t,id)=>{const g=G(id);return g&&!g.isDech?champsDe(g.type_id||t.type).filter(c=>c.qui==="remplit"):[]};
/** Résumé des valeurs saisies sur place lors d'un passage. */
function resumePassage(t,id){const cs=champsRemplis(t,id),d=(t.saisies||{})[id]||{},v=cs.filter(c=>!vide(d[c.id]));
 return v.length?`<br><span class="small">${v.map(c=>`${esc(c.libelle)} : <b>${esc(valeurLisible(c,d[c.id]))}</b>`).join(" · ")}</span>`:""}
const boutonSaisie=(t,id)=>champsRemplis(t,id).length&&partie(t)?`<button class="btn ghost sm" data-act="voirSaisie" data-t="${t.id}" data-a="${esc(id)}" title="Valeurs saisies sur place (volumes, paiement…)" aria-label="Saisies du passage">${I.doc}</button>`:"";
function saisiePanel(){const t=T(S.form.t),id=S.form.a,g=G(id),cs=champsRemplis(t,id),d=(t.saisies||{})[id]||{};
 return `<div class="scrim" data-act="closePanel"></div><aside class="panel" role="dialog" aria-modal="true" aria-label="Saisies du passage">
 <div class="ph"><div class="grow"><h2>Saisies du passage</h2><span class="small muted">${esc(fullName(g))} · ${esc(tName(t))} · ${fdate(t.date)}</span></div><button class="btn ghost" data-act="closePanel" aria-label="Fermer">${I.x}</button></div>
 <div class="pb"><p class="small muted">Remplies par le chauffeur sur place ; corrigez-les ici si besoin.</p><div class="grid2 champs-f">${cs.map(c=>`<div class="${c.type==="long"||c.type==="multiple"?"pleine":""}">${saisieChamp(c,d[c.id],"sx-")}</div>`).join("")}</div></div>
 <div class="pf"><span class="grow"></span><button class="btn pri" data-act="saveSaisie">Enregistrer</button></div></aside>`}
document.addEventListener("click",async e=>{const b=e.target.closest("[data-act]");if(!b||!COMPTE)return;const a=b.dataset.act;
 if(a==="voirSaisie"){S.form={t:b.dataset.t,a:b.dataset.a};S.panel="saisie";render()}
 else if(a==="saveSaisie"&&S.panel==="saisie"){if(lectureSeule())return;const t=T(S.form.t),id=S.form.a,d={...((t.saisies||{})[id]||{})};
  champsRemplis(t,id).forEach(c=>{const v=lireChamp(c,"sx-");if(v===undefined)return;if(vide(v))delete d[c.id];else d[c.id]=v});
  await enr(async()=>{const {data,error}=await sb.from("tournees").select("saisies").eq("id",t.id);if(error)throw error;  // dernières saisies du chauffeur
   const s={...((data&&data[0]&&data[0].saisies)||t.saisies||{}),[id]:d};const r=await sb.from("tournees").update({saisies:s}).eq("id",t.id);if(r.error)throw r.error;t.saisies=s;S.panel=null},"Saisies enregistrées")}});

/* ---------- fiches d'intervention : à renvoyer au donneur d'ordre (ex. syndicat de collecte) ----------
   Une ligne (ou une page imprimée) par intervention de la période, avec tous les champs de son type :
   ceux du bureau, ceux montrés au chauffeur, et ceux remplis sur place lors de ce passage. */
function passagesPeriode(p,typeId){const l=[];
 toursPeriode(p).filter(partie).sort((a,b)=>a.date.localeCompare(b.date)).forEach(t=>t.ids.forEach(id=>{const g=G(id);if(!g||g.isDech)return;const y=TY(g.type_id)||TY(t.type);
  if(typeId&&(!y||y.id!==typeId))return;l.push({t,id,g,y})}));return l}
const typesPassages=p=>{const n={};passagesPeriode(p).forEach(x=>{if(x.y)n[x.y.id]=(n[x.y.id]||0)+1});return TYPES.filter(y=>n[y.id]).map(y=>({y,n:n[y.id]}))};
const statutPassage=(t,id)=>t.st[id]?ST_LIB[t.st[id]]:"Non traité";
function carteFiches(p){const ty=typesPassages(p);if(!ty.length)return"";if(!ty.some(x=>x.y.id===S.fiType))S.fiType=ty[0].y.id;const n=ty.find(x=>x.y.id===S.fiType).n;
 return `<div class="card"><h3>Fiches d'intervention</h3>
 <p class="small muted">Chaque intervention de la période avec tous les champs de son type, remplis au bureau et par l'équipe sur place : à renvoyer au donneur d'ordre.</p>
 <div class="row"><label class="f" style="margin:0">Type<select id="fi-type">${ty.map(x=>`<option value="${x.y.id}" ${x.y.id===S.fiType?"selected":""}>${esc(x.y.nom)} (${x.n})</option>`).join("")}</select></label>
 <button class="btn" data-act="fichesXlsx">${I.dl}Exporter (Excel)</button><button class="btn" data-act="fichesImp">${I.doc}Imprimer les ${n} fiche${n>1?"s":""}</button></div></div>`}
function lignesFiches(p,typeId){const y=TY(typeId),cs=(y&&y.champs)||[];
 const tete=["Date","Tournée","Chauffeur","Équipe","Camion","Statut","Motif","Nom","Prénom","Téléphone","E-mail","Adresse","Code postal","Commune",...cs.map(c=>c.libelle+(c.type==="nombre"&&c.unite?` (${c.unite})`:"")),"Photo de preuve","Remarque de l'équipe"];
 const rows=passagesPeriode(p,typeId).map(({t,id,g})=>{const d=valeurs(t,id);
  return[t.date,tName(t),CHn(t.ch),equipe(t).slice(1).join(", "),CAMn(t.cam),statutPassage(t,id),(t.motifs||{})[id]||"",g.nom,g.prenom,g.tel,g.email,g.adr,g.cp,g.ville,
   ...cs.map(c=>vide(d[c.id])?"":c.type==="nombre"&&Number.isFinite(+d[c.id])?+d[c.id]:c.type==="case"?(d[c.id]?"Oui":"Non"):valeurLisible(c,d[c.id]).replace(new RegExp(" "+(c.unite||"\u0000")+"$"),"")),
   preuveDe(t.id,id)?"Oui":"",t.remarque||""]});
 return{y,tete,rows}}
async function fichesXlsx(){const p=periodeBilan(),{y,tete,rows}=lignesFiches(p,S.fiType);if(!y)return;
 await chargerScript("/vendor/xlsx/xlsx.full.min.js");const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet([tete,...rows]);
 ws["!cols"]=tete.map((h,k)=>({wch:Math.min(40,Math.max(10,h.length+2,...rows.map(r=>String(r[k]??"").length+1)))}));ws["!autofilter"]={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:rows.length,c:tete.length-1}})};
 XLSX.utils.book_append_sheet(wb,ws,y.nom.replace(/[\[\]:*?/\\]/g," ").slice(0,31));
 telecharger(`fiches-${y.nom.normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/gi,"-").toLowerCase()}-${p.cle}.xlsx`,new Blob([XLSX.write(wb,{type:"array",bookType:"xlsx"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}))}
function fichesImp(){const p=periodeBilan(),y=TY(S.fiType),l=y?passagesPeriode(p,y.id):[],cs=(y&&y.champs)||[];
 const fiche=({t,id,g},k)=>{const d=valeurs(t,id);
  return `<article class="synthese fiche-int"><header class="between"><div><p class="small muted" style="margin:0">${esc(COMPTE.entreprise.nom)}</p><h2>${esc(y.nom)}</h2><p style="margin:0">Fiche d'intervention n° ${k+1} · ${new Date(t.date+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</p></div><span class="chip ${stCl(t.st[id])}">${statutPassage(t,id)}</span></header>
  <div class="sgrid"><div><h3>Client</h3><p><b>${esc(fullName(g))}</b><br>${esc(g.adr)}<br>${esc(g.cp)} ${esc(g.ville)}${g.tel?`<br>${esc(g.tel)}`:""}${g.email?`<br>${esc(g.email)}`:""}</p></div>
   <div><h3>Intervention</h3><p>Équipe : ${equipe(t).map(esc).join(", ")}<br>Camion : ${esc(CAMn(t.cam))}${(t.motifs||{})[id]?`<br>Motif : ${esc(t.motifs[id])}`:""}${preuveDe(t.id,id)?"<br>Photo de preuve prise":""}</p></div></div>
  <table class="dt syn"><tbody>${cs.map(c=>`<tr><th>${esc(c.libelle)}</th><td>${vide(d[c.id])?"":esc(valeurLisible(c,d[c.id]))}</td></tr>`).join("")}</tbody></table>
  ${t.remarque?`<p class="small"><b>Remarque de l'équipe (tournée) :</b> ${esc(t.remarque)}</p>`:""}</article>`};
 return `<div class="row noprint" style="justify-content:space-between"><button class="btn ghost sm" style="padding-left:2px" data-nav="bilan">← Bilan</button><span class="small muted">${l.length} fiche${l.length>1?"s":""} · ${esc(p.court)}</span><button class="btn pri" data-act="imprimer">${I.dl}Imprimer ou enregistrer en PDF</button></div>
 ${l.length?l.map(fiche).join(""):`<div class="empty">Aucune intervention sur la période.</div>`}`}
document.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(!b||!COMPTE)return;const a=b.dataset.act;
 if(a==="fichesXlsx")fichesXlsx().catch(err=>toast(messageErreur(err)));
 else if(a==="fichesImp"){S.view="fichesImp";render();scrollTo({top:0})}});
document.addEventListener("change",e=>{if(e.target.id==="fi-type"){S.fiType=e.target.value;render()}});
