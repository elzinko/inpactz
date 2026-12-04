/* Appli admin : fiches, import, tournées, planning, équipe, camions, déchetteries, compte.
   Données dans Supabase (bdd.js), ordre de passage par le moteur Rust/WebAssembly et tracés Valhalla (lib/optimise.js). */
const S={view:"planning",q:"",ville:"",tf:"",sort:{k:"nom",d:1},sel:new Set(),panel:null,form:null,confirm:false,
 tq:"",tch:"",tst:"",tcam:"",tfo:false,td:null,tpq:"",imp:null,cq:"",pday:addDays(TODAY,1),pstart:monday(TODAY),cal:null,pmode:"veille",file:[],busy:false,lecture:""};
I.cog=sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>');
const NAV=[["planning","Planning",I.cal],["tournees","Tournées",I.route],["fiches","Fiches",I.doc],["chauffeurs","Équipe",I.users],["dech","Déchetteries",I.bin],["bilan","Bilan",sv('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-6"/>')],["compte","Compte",I.cog]];
const toursOf=id=>TOURS.filter(t=>t.ids.includes(id));
const upcoming=t=>statut(t)[0]!=="Terminée";

function render(){
 if(!COMPTE){$("#main").innerHTML=accueil();$("#layer").innerHTML="";$("#sideNav").innerHTML=$("#tabNav").innerHTML="";return}
 const cur=S.view==="tedit"?(S.back||"tournees"):S.view==="synthese"?"tournees":S.view==="fichesImp"?"bilan":S.view==="import"?"fiches":S.view;
 const nav=NAV.map(([k,l,ic])=>`<button data-nav="${k}" ${cur===k?'aria-current="page"':''}>${ic}${l}</button>`).join("");
 $("#sideNav").innerHTML=nav;$("#tabNav").innerHTML=nav;
 $("#entNom").textContent=$("#entNom2").textContent=COMPTE.entreprise.nom;
 $("#main").innerHTML=bandeau()+({planning,fiches,tournees,tedit,chauffeurs,dech:dechView,import:importer,compte,bilan,synthese:syntheseAdmin,fichesImp})[S.view]();
 $("#layer").innerHTML=S.panel?panel():"";
 const clair=S.panel==="dech"&&S.view==="dech";document.body.dataset.panel=S.panel?(clair?"clair":"1"):"";
 monterCartes();monterCarteOsm();
}
const sortTh=(k,l,cls="")=>`<th class="${cls}" ${S.sort.k===k?`aria-sort="${S.sort.d>0?"ascending":"descending"}"`:""}><button data-sort="${k}">${l}${S.sort.k===k?(S.sort.d>0?I.up:I.down):I.sort}</button></th>`;

/* ---------- fiches ---------- */
function ficheRows(){
 const q=S.q.trim().toLowerCase();
 let r=F.filter(f=>(!q||[f.nom,f.prenom,f.tel,f.email,f.adr,f.ville,f.cp,f.infos,f.notes].join(" ").toLowerCase().includes(q))
  &&(!S.ville||f.ville===S.ville)&&(!S.fty||(S.fty==="sans"?!TY(f.type_id):f.type_id===S.fty))
  &&(!S.tf||(S.tf==="sans"?!toursOf(f.id).some(upcoming):toursOf(f.id).some(upcoming))));
 const k=S.sort.k;r.sort((a,b)=>String(a[k]).localeCompare(String(b[k]),"fr")*S.sort.d);return r}
function fiches(){
 const rows=ficheRows(),villes=[...new Set(F.map(f=>f.ville))].sort();
 const allSel=rows.length&&rows.every(f=>S.sel.has(f.id)),nf=[S.ville,S.tf,S.fty].filter(Boolean).length;
 return `<div class="head"><div><h2>Fiches clients</h2><p class="lead small">${F.length} fiches. Seul le bureau peut les voir et les modifier.</p></div>
 <div class="row"><label class="btn pri" for="phIn" title="Fiche papier, courrier, bon : lu sur votre appareil">${I.cam}Photo ou PDF</label><label class="btn" for="xlIn" title="Une ligne par client (.xlsx, .xls, .ods, .csv)">${I.xls}Excel</label><button class="btn" data-act="newFiche">${I.plus}Nouvelle fiche</button>
 <input type="file" id="phIn" accept="image/*,application/pdf" multiple hidden><input type="file" id="xlIn" accept=".xlsx,.xls,.ods,.csv" hidden></div></div>
 ${chargeCarte()}${S.lecture?`<div class="card"><span class="vis">${I.clock}${esc(S.lecture)}</span></div>`:""}
 <div class="tool"><div class="search">${I.search}<input type="search" id="q" placeholder="Nom, téléphone, e-mail, adresse, infos…" value="${esc(S.q)}" autocomplete="off"></div>
 <div class="fwrap"><button class="btn ${nf?"on":""}" data-act="tfilt" aria-expanded="${!!S.tfo}">${I.sort}Filtres${nf?`<span class="badge">${nf}</span>`:""}</button>
 ${S.tfo?`<div class="fpop"><label class="f">Commune<select id="ville"><option value="">Toutes</option>${villes.map(v=>`<option ${v===S.ville?"selected":""}>${esc(v)}</option>`).join("")}</select></label>
  ${TYPES.length?`<label class="f">Type d'intervention<select id="fty"><option value="">Tous</option>${TYPES.map(y=>`<option value="${y.id}" ${S.fty===y.id?"selected":""}>${esc(y.nom)}</option>`).join("")}<option value="sans" ${S.fty==="sans"?"selected":""}>Sans type</option></select></label>`:""}
  <div class="f"><span>Tournée</span><div class="chips">${[["sans","Sans tournée prévue"],["avec","Dans une tournée prévue"]].map(([k,l])=>`<button class="chip ${S.tf===k?"sp":""}" data-act="ftf" data-v="${k}">${l}</button>`).join("")}</div></div>
  <div class="between"><button class="btn ghost sm" data-act="fclear" ${nf?"":"disabled"}>Tout effacer</button><button class="btn pri sm" data-act="tfilt">Voir ${rows.length} fiche${rows.length>1?"s":""}</button></div></div>`:""}</div>
 </div>
 ${S.sel.size?`<div class="bulk"><b>${S.sel.size} sélectionnée${S.sel.size>1?"s":""}</b><select id="bulkTour"><option value="">Ajouter à une tournée…</option>${TOURS.filter(upcoming).map(t=>`<option value="${t.id}">${esc(tName(t))} · ${fdate(t.date)}</option>`).join("")}<option value="new">Nouvelle tournée avec ces fiches</option></select><button class="btn sm danger" data-act="bulkDel">${I.trash}Supprimer</button><button class="btn sm ghost" data-act="clearSel">Annuler</button></div>`:""}
 ${rows.length?`<div class="tblw"><table class="dt"><thead><tr><th><input type="checkbox" data-act="selAll" ${allSel?"checked":""} aria-label="Tout sélectionner"></th>${sortTh("nom","Nom")}${sortTh("prenom","Prénom")}${sortTh("tel","Téléphone")}${sortTh("email","E-mail","hm")}${sortTh("adr","Adresse")}${sortTh("ville","Commune")}<th>Tournées</th>${sortTh("cree","Créée","hm")}</tr></thead>
 <tbody>${rows.map(f=>{const ts=toursOf(f.id).filter(upcoming);return `<tr data-row="${f.id}" class="${S.sel.has(f.id)?"sel":""}"><td class="ck"><input type="checkbox" data-ck="${f.id}" ${S.sel.has(f.id)?"checked":""} aria-label="Sélectionner"></td>
  <td class="lead1 nw">${typeChip(f.type_id,true)} <b>${esc(f.nom.toUpperCase())}</b><span class="mo"> ${esc(f.prenom)}</span></td><td class="hm">${esc(f.prenom)}</td><td class="mono nw">${esc(f.tel)}</td><td class="hm">${esc(f.email)||'<span class="muted">—</span>'}</td><td>${esc(f.adr)}</td><td>${esc(f.cp)} ${esc(f.ville)}</td>
  <td><span class="chips">${ts.length?ts.map(t=>`<span class="chip">${esc(tName(t))}</span>`).join(""):'<span class="chip">Aucune</span>'}</span></td><td class="hm mono small nw">${new Date(f.cree).toLocaleDateString("fr-FR")}</td></tr>`}).join("")}</tbody></table></div>
 <span class="foot-count">${rows.length} fiche${rows.length>1?"s":""} affichée${rows.length>1?"s":""}${rows.length<F.length?` sur ${F.length}`:""}</span>`:`<div class="empty">Aucune fiche ne correspond à la recherche.</div>`}`}

/* ---------- panneau fiche ---------- */
function panel(){
 if(S.panel==="chauffeur")return chPanel();
 if(S.panel==="eq")return eqPanel();
 if(S.panel==="cam")return camPanel();
 if(S.panel==="dech")return dechPanel();
 if(S.panel==="type")return typePanel();
 if(S.panel==="preuve")return preuvePanel();
 if(S.panel==="saisie")return saisiePanel();
 const f=S.form,isNew=!G(f.id),hi=k=>S.form._photo&&f[k]?' class="read"':"";
 const fld=(k,l,t="text",ph="")=>`<label class="f">${l}<input type="${t}" id="p-${k}" value="${esc(f[k])}" placeholder="${ph}" autocomplete="off"${hi(k)}></label>`;
 const hist=isNew?[]:toursOf(f.id).sort((a,b)=>(b.date||"9").localeCompare(a.date||"9"));
 return `<div class="scrim" data-act="closePanel"></div><aside class="panel" role="dialog" aria-modal="true" aria-label="Fiche">
 <div class="ph"><div class="grow"><h2>${isNew?"Nouvelle fiche":esc(fullName(f))}</h2>${isNew?"":`<span class="small muted">Créée le ${new Date(f.cree).toLocaleDateString("fr-FR")}</span>`}</div><button class="btn ghost" data-act="closePanel" aria-label="Fermer">${I.x}</button></div>
 <div class="pb">
  ${f._photo?`<p class="note">Lu sur « ${esc(f._src||"le fichier")} »${S.file.length?` · encore ${S.file.length} fiche${S.file.length>1?"s":""} à vérifier après celle-ci`:""}. Vérifiez les champs surlignés.</p>${f._texte?`<details class="small"><summary>Texte lu sur le document</summary><pre style="white-space:pre-wrap;font:.75rem var(--f-mono);max-height:180px;overflow:auto">${esc(f._texte)}</pre></details>`:""}`:""}
  ${(()=>{const k=cleTel(f.tel),o=k.length>=9&&F.find(x=>x.id!==f.id&&cleTel(x.tel)===k);return o?`<p class="note">Une fiche existe déjà avec ce téléphone : <b>${esc(fullName(o))}</b>, ${esc(o.adr)} ${esc(o.ville)}. <button class="btn ghost sm" style="text-decoration:underline;color:var(--sp);min-height:0;padding:0" data-act="useExisting" data-id="${o.id}">Mettre à jour cette fiche</button></p>`:""})()}
  <div class="card"><h3>Identité</h3><div class="grid2">${fld("nom","Nom")}${fld("prenom","Prénom")}</div></div>
  ${TYPES.length?`<div class="card"><h3>Type d'intervention</h3>${puceTypes(f.type_id||"")}</div>`:""}
  ${carteChamps(f)}
  <div class="card"><h3>Contact</h3><div class="grid2">${fld("tel","Téléphone","tel","06 12 34 56 78")}${fld("email","E-mail","email","facultatif")}</div></div>
  <div class="card"><h3>Adresse</h3>${fld("adr","N° et rue").replace("<input ",'<input data-adr="p" ')}<div class="grid2">${fld("cp","Code postal")}${fld("ville","Commune")}</div>
   ${f.lat?`<div class="map" style="height:150px">${pinMap(f)}</div><span class="small muted mono">Position trouvée : ${f.lat.toFixed(4)}, ${f.lon.toFixed(4)}</span>`:`<span class="small muted">La position sera recherchée à l'enregistrement.</span>`}</div>
  <div class="card"><h3>Pour le chauffeur</h3><label class="f">Informations complémentaires<textarea id="p-infos" placeholder="Digicode, étage, où trouver le bac…"${hi("infos")}>${esc(f.infos)}</textarea></label><span class="vis">${I.nav}Affiché sur le téléphone du chauffeur.</span></div>
  <div class="card"><h3>Fin de tournée</h3><label class="f">Déchetterie proposée<select id="p-dech"><option value="">Aucune</option>${DECH.map(d=>`<option value="${d.id}" ${f.dech===d.id?"selected":""}>${esc(d.nom)}</option>`).join("")}</select></label><span class="vis">${I.bin}Sert à proposer la déchetterie en fin de tournée.${f.lat?` La plus proche : ${esc(D(nearestDech(f))?.nom||"")}.`:""}</span></div>
  <div class="card"><h3>Notes internes</h3><textarea id="p-notes" placeholder="Visible uniquement au bureau">${esc(f.notes)}</textarea><span class="vis">Jamais affiché au chauffeur.</span></div>
  ${isNew?"":`<div class="card"><h3>Historique des tournées</h3>${hist.length?`<ul class="hist">${hist.map(t=>{const s=t.st[f.id];return `<li><span>${fdate(t.date)} · ${esc(tName(t))} · ${esc(CHn(t.ch))}${resumePassage(t,f.id)}</span><span class="chip ${stCl(s)}">${ST_LIB[s]||statut(t)[0]}</span></li>`}).join("")}</ul>`:`<span class="small muted">Jamais passé dans une tournée.</span>`}</div>`}
  ${S.confirm?`<div class="confirm"><span class="grow">Supprimer définitivement cette fiche ? Elle sera retirée des tournées.</span><button class="btn sm" data-act="noDel">Garder</button><button class="btn sm danger" data-act="yesDel">Supprimer</button></div>`:""}
 </div>
 <div class="pf">${isNew?"":`<button class="btn ghost danger" data-act="askDel">${I.trash}<span class="lbl">Supprimer</span></button><button class="btn ghost" data-act="dup">${I.copy}<span class="lbl">Dupliquer</span></button>`}<span class="sp"></span><button class="btn" data-act="closePanel">Annuler</button><button class="btn pri" data-act="saveFiche">Enregistrer</button></div>
 </aside>`}
function pinMap(f){const tmp=!G(f.id);if(tmp)F.push(f);const o=mapSVG([f.id],{h:150,route:false,labels:false,focus:true});if(tmp)F.pop();return o}
function readPanel(){lireChampsFiche(S.form);["nom","prenom","tel","email","adr","cp","ville","infos","notes","dech","type_id"].forEach(k=>{const e=$("#p-"+k);if(e)S.form[k]=e.value.trim()})}

/* ---------- tournées ---------- */
const crewCell=t=>`<b>${esc(CHn(t.ch))}</b>${t.eq&&t.eq.length?`<span class="muted"> + ${t.eq.map(PN).map(esc).join(", ")}</span>`:""}`;
const dayTours=d=>TOURS.filter(t=>t.date===d).sort((a,b)=>CHn(a.ch).localeCompare(CHn(b.ch)));
function dayIssues(ts){const out=[],seen={},cl={};
 ts.forEach(t=>{[t.ch,...(t.eq||[])].forEach(p=>{(seen[p]=seen[p]||[]).push(t)});t.ids.forEach(f=>{(cl[f]=cl[f]||[]).push(t)})});
 Object.entries(seen).forEach(([p,l])=>{if(l.length>1)out.push(`${esc(PN(p))} est prévu dans ${l.length} tournées : ${l.map(t=>"« "+esc(tName(t))+" »").join(" et ")}.`)});
 Object.entries(cl).forEach(([f,l])=>{if(l.length>1)out.push(`${esc(fullName(G(f)))} est dans ${l.length} tournées : ${l.map(t=>"« "+esc(tName(t))+" »").join(" et ")}.`)});
 const cams={};ts.forEach(t=>{if(t.cam)(cams[t.cam]=cams[t.cam]||[]).push(t);else out.push(`« ${esc(tName(t))} » n'a pas de camion.`)});
 Object.entries(cams).forEach(([c,l])=>{if(l.length>1)out.push(`Le camion ${esc(CAMn(c))} est prévu dans ${l.length} tournées : ${l.map(t=>"« "+esc(tName(t))+" »").join(" et ")}.`)});
 ts.forEach(t=>{if(!t.ch)out.push(`« ${esc(tName(t))} » n'a pas de chauffeur.`)});
 ts.forEach(t=>{if(!t.eq||!t.eq.length)out.push(`« ${esc(tName(t))} » n'a pas d'équipier.`)});
 ts.forEach(t=>alertesHoraires(t).forEach(m=>out.push(`« ${esc(tName(t))} » : ${esc(m)}`)));
 return out}
function monday(d){const x=new Date(d+"T12:00:00"),w=(x.getDay()+6)%7;return addDays(d,-w)}
function calPop(d){const m=S.cal,first=new Date(m+"-01T12:00:00"),start=monday(m+"-01"),days=[...Array(42)].map((_,n)=>addDays(start,n));
 return `<div class="calp"><div class="between"><button class="btn ghost sm" data-act="calm" data-n="-1" aria-label="Mois précédent">${I.prev}</button><b style="text-transform:capitalize">${first.toLocaleDateString("fr-FR",{month:"long",year:"numeric"})}</b><button class="btn ghost sm" data-act="calm" data-n="1" aria-label="Mois suivant">${I.next}</button></div>
 <div class="calg">${["lu","ma","me","je","ve","sa","di"].map(w=>`<span class="muted">${w}</span>`).join("")}${days.map(x=>{const c=TOURS.filter(t=>t.date===x).length;return `<button class="${x.slice(0,7)!==m?"out":""} ${x===d?"on":""} ${x===TODAY?"today":""}" data-act="pday" data-d="${x}">${+x.slice(8)}${c?"<i></i>":""}</button>`}).join("")}</div></div>`}
function planning(){
 const d=S.pday,ts=dayTours(d),unp=TOURS.filter(t=>!t.date),todo=ts.filter(t=>!partie(t)),rdy=todo.filter(t=>t.ch&&t.cam).length,prog=todo.filter(t=>t.prog),iss=dayIssues(ts);
 const people=new Set(ts.flatMap(t=>[t.ch,...(t.eq||[])])),freeCh=CH.filter(c=>!people.has(c.id)),freeEq=EQ.filter(x=>!people.has(x.id)),freeCam=CAM.filter(c=>!ts.some(t=>t.cam===c.id));
 const isToday=d===TODAY,isTomorrow=d===addDays(TODAY,1),past=d<TODAY;
 const modes=[["now","Maintenant"],...(d>TODAY?[["veille","Veille, 18 h"]]:[]),...(d>=TODAY?[["jourj","Jour J, 6 h"]]:[])];
 if(!modes.some(m=>m[0]===S.pmode))S.pmode=modes[modes.length>1?1:0][0];
 const days=[...new Set(TOURS.map(t=>t.date).filter(x=>x>=TODAY))].sort().slice(0,6);
 return `<div class="head"><div><h2>Planning</h2><p class="lead small">Préparez les tournées d'une journée, puis lancez-les la veille ou le jour même.</p></div></div>
 <div class="card pday"><div class="phead"><b class="dname">${new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short",year:"numeric"}).replace(/\./g,"")}</b>
  <button class="btn sm ghost" data-act="pday" data-d="${TODAY}" ${d===TODAY?'style="visibility:hidden"':""}>Aujourd'hui</button><button class="btn sm" data-act="cal" aria-expanded="${!!S.cal}" aria-label="Calendrier">${I.cal}<span class="lbl">Calendrier</span></button>${S.cal?calPop(d):""}</div>
  <div class="strip"><button class="btn ghost sar" data-act="pwk" data-n="-7" aria-label="Semaine précédente">${I.prev}</button>
  <div class="days">${[0,1,2,3,4,5,6].map(n=>{const x=addDays(S.pstart,n),dt=new Date(x+"T12:00:00"),c=TOURS.filter(t=>t.date===x).length;
   return `<button class="dcell ${x===d?"on":""} ${x===TODAY?"today":""}" data-act="pday" data-d="${x}"><span class="wd">${dt.toLocaleDateString("fr-FR",{weekday:"short"}).replace(".","")}</span><b>${dt.getDate()}</b><span class="mo2">${dt.toLocaleDateString("fr-FR",{month:"short"}).replace(".","")}</span><span class="dots">${c?Array(Math.min(c,4)).fill('<i></i>').join(""):""}</span></button>`}).join("")}</div>
  <button class="btn ghost sar" data-act="pwk" data-n="7" aria-label="Semaine suivante">${I.next}</button></div></div>
 ${ts.length?`<div class="stats"><div class="stat"><b>${ts.length}</b><span>Tournées</span></div><div class="stat"><b>${ts.reduce((a,t)=>a+t.ids.length,0)}</b><span>Clients</span></div><div class="stat"><b>${nb(ts.reduce((a,t)=>a+km(seq(t)),0))}</b><span>km</span></div><div class="stat"><b>${people.size}</b><span>Personnes</span></div></div>
 <div class="pgrid">${ts.map(t=>{const [l,c]=statut(t);return `<button class="fitem tcard" data-tour="${t.id}"><span class="between" style="color:var(--ink)"><b>${esc(tName(t))}</b><span class="chip ${c}">${l}</span></span>
  <span class="crew">${I.truck}<b>${esc(CAMn(t.cam))}</b>${t.cam?`<span>${esc(CAM.find(c=>c.id===t.cam).desc)}</span>`:""}</span>
  <span class="crew">${I.users}<span><b>${esc(CHn(t.ch))}</b>${t.eq&&t.eq.length?" + "+t.eq.map(PN).map(esc).join(", "):' <span class="chip warn">sans équipier</span>'}</span></span>
  <span>${t.ids.length} client${t.ids.length>1?"s":""} · ${nb(km(seq(t)))} km · ${fdur(duree(seq(t)))}${t.dech?" · "+esc(D(t.dech).nom.replace("Déchetterie de ","Déch. ")):""}</span>
  ${t.prog&&!partie(t)?`<span class="crew" style="color:var(--warn)">${I.clock}Envoi programmé : ${PROG[t.prog].toLowerCase()}</span>`:""}${partie(t)?progBar(t):""}</button>`}).join("")}
  <button class="fitem tadd" data-act="newTourDay">${I.plus}<span>Nouvelle tournée ce jour</span></button>${past?"":boutonsModeles()}</div>
 ${unp.length&&!past?`<div class="card"><div class="between"><h3>À planifier</h3><span class="chip">${unp.length}</span></div><p class="small muted">Tournées prêtes, sans date. Ajoutez-les à ce jour.</p>
  <ul class="unp">${unp.map(t=>`<li><button class="go" data-tour="${t.id}"><b>${esc(tName(t))}</b><span>${t.ids.length} client${t.ids.length>1?"s":""} · ${nb(km(seq(t)))} km${t.cam?" · "+esc(CAMn(t.cam)):""}${t.ch?" · "+esc(CHn(t.ch)):""}</span></button><button class="btn sm" data-act="planOn" data-id="${t.id}">${I.plus}${fdate(d)}</button></li>`).join("")}</ul></div>`:""}
 ${iss.length?`<div class="card warnc"><h3>${I.warn}À vérifier</h3><ul>${iss.map(x=>`<li>${x}</li>`).join("")}</ul></div>`:""}
 <div class="card"><div class="between"><h3>Disponibles ce jour</h3></div><p class="small">${freeCh.length?`Chauffeurs : <b>${freeCh.map(c=>esc(c.nom)).join(", ")}</b>`:"Tous les chauffeurs sont pris."}<br>${freeEq.length?`Équipiers : <b>${freeEq.map(c=>esc(c.nom)).join(", ")}</b>`:"Tous les équipiers sont pris."}<br>${freeCam.length?`Camions : <b>${freeCam.map(c=>esc(c.nom)).join(", ")}</b>`:"Tous les camions sont pris."}</p></div>
 ${past?"":`<div class="card launch"><h3>Lancer la journée</h3>
  ${todo.length?`<p class="small muted">${todo.length} tournée${todo.length>1?"s":""} pas encore envoyée${todo.length>1?"s":""}${prog.length?`, dont ${prog.length} déjà programmée${prog.length>1?"s":""}`:""}.${rdy<todo.length?` ${todo.length-rdy} sans camion ou chauffeur ne partira pas.`:""} Chaque chauffeur ne recevra que la sienne.</p>
  <div class="seg" role="group" aria-label="Quand envoyer">${modes.map(([k,l])=>`<button data-act="pmode" data-m="${k}" aria-pressed="${S.pmode===k}">${l}</button>`).join("")}</div>
  <div class="row"><button class="btn pri" data-act="launchDay">${S.pmode==="now"?`Envoyer ${rdy} tournée${rdy>1?"s":""}`:`Programmer ${rdy} tournée${rdy>1?"s":""}`}</button>${prog.length?`<button class="btn ghost" data-act="unprog">Annuler la programmation</button>`:""}</div>`
  :`<p class="small muted">Toutes les tournées du jour sont envoyées.</p>`}</div>`}`
 :`<p class="small muted">Aucune tournée ce jour.</p><div class="pgrid"><button class="fitem tadd" data-act="newTourDay">${I.plus}<span>Nouvelle tournée ce jour</span></button>${past?"":boutonsModeles()}</div>${unp.length&&!past?`<div class="card"><div class="between"><h3>À planifier</h3><span class="chip">${unp.length}</span></div><ul class="unp">${unp.map(t=>`<li><button class="go" data-tour="${t.id}"><b>${esc(tName(t))}</b><span>${t.ids.length} client${t.ids.length>1?"s":""} · ${nb(km(seq(t)))} km</span></button><button class="btn sm" data-act="planOn" data-id="${t.id}">${I.plus}${fdate(d)}</button></li>`).join("")}</ul></div>`:""}`}`}
/** État d'import d'une tournée : envoi des photos, lecture en attente (aucun Itinerez ouvert), lecture en cours. */
const importEnCours=t=>!!(t&&t.imp);
function importChip(t){const m=t.imp;if(!m)return"";const n=`${m.fait||0}/${m.total||"?"}`,frais=Date.now()-Date.parse(m.maj||0)<3*60000;
 if(m.etat==="envoi")return frais?`<span class="chip info">Envoi des photos…</span>`:`<span class="chip warn" title="L'envoi depuis le téléphone s'est arrêté">Envoi interrompu</span>`;
 if(m.etat==="lecture"&&frais)return`<span class="chip info" title="${esc(m.etape||"")}">Lecture ${n}</span>`;
 return`<span class="chip warn" title="Les photos sont reçues : elles seront lues dès qu'Itinerez est ouvert sur un appareil">Lecture en attente ${n}</span>`}
function tournees(){
 const q=S.tq.toLowerCase();
 const rows=TOURS.filter(t=>(!q||(tName(t)+" "+CAMn(t.cam)+" "+equipe(t).join(" ")+" "+t.ids.map(i=>G(i)?fullName(G(i)):"").join(" ")).toLowerCase().includes(q))&&(!S.tch||t.ch===S.tch)&&(!S.tcam||t.cam===S.tcam)&&(!S.tst||statut(t)[0]===S.tst)).sort((a,b)=>(!a.date?-1:!b.date?1:b.date.localeCompare(a.date)));
 const nf=[S.tch,S.tcam,S.tst].filter(Boolean).length;
 return `<div class="head"><div><h2>Tournées</h2><p class="lead small">${TOURS.length} tournées, dont ${TOURS.filter(t=>!t.date).length} pas encore planifiées. Une tournée se crée sans date et se pose sur un jour dans le Planning.</p></div><button class="btn pri" data-act="newTour">${I.plus}Nouvelle tournée</button></div>
 ${chargeCarte()}${carteModeles()}
 <div class="tool"><div class="search">${I.search}<input type="search" id="tq" placeholder="Commune, chauffeur, camion, client…" value="${esc(S.tq)}" autocomplete="off"></div>
 <div class="fwrap"><button class="btn ${nf?"on":""}" data-act="tfilt" aria-expanded="${!!S.tfo}">${I.sort}Filtres${nf?`<span class="badge">${nf}</span>`:""}</button>
 ${S.tfo?`<div class="fpop"><label class="f">Chauffeur<select id="tch"><option value="">Tous</option>${CH.map(c=>`<option value="${c.id}" ${S.tch===c.id?"selected":""}>${esc(c.nom)}</option>`).join("")}</select></label>
  <label class="f">Camion<select id="tcam"><option value="">Tous</option>${CAM.map(c=>`<option value="${c.id}" ${S.tcam===c.id?"selected":""}>${esc(c.nom)}</option>`).join("")}</select></label>
  <div class="f"><span>Statut</span><div class="chips">${["Non planifiée","Brouillon","Programmée","Envoyée","En cours","Terminée"].map(x=>`<button class="chip ${S.tst===x?"sp":""}" data-act="tstat" data-v="${x}">${x}</button>`).join("")}</div></div>
  <div class="between"><button class="btn ghost sm" data-act="tclear" ${nf?"":"disabled"}>Tout effacer</button><button class="btn pri sm" data-act="tfilt">Voir ${rows.length} tournée${rows.length>1?"s":""}</button></div></div>`:""}</div>
 </div>
 ${rows.length?`<div class="tblw"><table class="dt"><thead><tr><th>Date</th><th>Communes</th><th>Camion</th><th>Équipe</th><th>Clients</th><th class="hm">Distance</th><th>Statut</th><th class="hm">Avancement</th></tr></thead>
 <tbody>${rows.map(t=>{const [l,c]=statut(t);return `<tr data-tour="${t.id}"><td class="nw mono small">${fdate(t.date)}</td><td class="lead1">${typeChip(t.type,true)} <b>${esc(tName(t))}</b></td><td><span class="chip">${esc(CAMn(t.cam))}</span></td><td>${crewCell(t)}</td><td class="mono">${t.ids.length}<span class="mo"> clients</span></td><td class="hm mono nw">${nb(km(seq(t)))} km</td><td>${importChip(t)||`<span class="chip ${c}">${l}</span>`}</td><td class="hm"><div class="bar">${progBar(t)}</div></td></tr>`}).join("")}</tbody></table></div>`:`<div class="empty">Aucune tournée ne correspond.</div>`}`}
const busy=(pid,d)=>d.date&&TOURS.find(t=>t.id!==d.id&&t.date===d.date&&(t.ch===pid||(t.eq||[]).includes(pid)));
const busyCam=(cid,d)=>cid&&d.date&&TOURS.find(t=>t.id!==d.id&&t.date===d.date&&t.cam===cid);
function tedit(){
 const d=S.td,old=d.id&&(T(d.id)||MODELES.find(x=>x.id===d.id)),sel=F.filter(f=>d.sel.has(f.id)).map(f=>f.id),ord=ordreCourant(d,sel),full=sel.length&&d.dech&&D(d.dech)?[...ord,"D:"+d.dech]:ord;
 const tt={type:d.type,depart:d.depart,date:d.date,dech:d.dech,ids:ord},pas=passages(full,tt),alH=sel.length?alertesHoraires(tt):[];
 const list=listePick(d);
 if(d.type)list.sort((a,b)=>(b.type_id===d.type)-(a.type_id===d.type));  // fiches du type de la tournée d'abord
 const other=id=>TOURS.find(t=>t.id!==d.id&&upcoming(t)&&t.ids.includes(id));
 const mod=!!d.estModele;
 return `<button class="btn ghost sm" style="align-self:flex-start;padding-left:2px" data-nav="${S.back||"tournees"}">← ${S.back==="planning"?"Planning":"Tournées"}</button>
 ${mod?`<div class="head"><h2>${old?"Tournée type":"Nouvelle tournée type"}</h2><span class="chip info">Modèle</span></div>
 <p class="note">Une tournée type se relance autant de fois que nécessaire avec « Lancer une tournée » : chaque lancement crée une nouvelle tournée avec ces clients, cet ordre, ce camion et cette équipe, que vous datez et ajustez.</p>`:
 `<div class="head"><h2>${old?esc(tName(old)):d.depuis?`Nouvelle tournée <span class="muted" style="font-size:.6em">d'après « ${esc(d.depuis)} »</span>`:"Nouvelle tournée"}</h2>${old?importChip(old)||`<span class="chip ${statut(old)[1]}">${statut(old)[0]}</span>`:""}</div>`}
 <div class="tgrid"><div style="display:flex;flex-direction:column;gap:14px;min-width:0">
  <div class="card">
   ${mod?`<label class="f">Nom de la tournée type<input type="text" id="td-modele" value="${esc(d.modele||"")}" placeholder="ex. Bacs PAV secteur nord"></label>`:""}
   <div class="grid2">${mod?`<input type="hidden" id="td-date" value="">`:`<label class="f">Jour<input type="date" id="td-date" value="${d.date}"></label>`}<label class="f">Camion<select id="td-cam"><option value="">À choisir</option>${CAM.map(c=>`<option value="${c.id}" ${c.id===d.cam?"selected":""}>${esc(c.nom)} · ${esc(c.desc)}${busyCam(c.id,d)?` (déjà dans « ${esc(tName(busyCam(c.id,d)))} »)`:""}</option>`).join("")}</select></label></div>
   <div class="grid3"><label class="f">Chauffeur<select id="td-ch"><option value="">À choisir</option>${CH.map(c=>`<option value="${c.id}" ${c.id===d.ch?"selected":""}>${esc(c.nom)}</option>`).join("")}</select></label>
   ${[0,1].map(k=>`<label class="f">Équipier ${k+1}<select id="td-eq${k}"><option value="">${k?"Personne":"Aucun"}</option>${EQ.map(x=>`<option value="${x.id}" ${d.eq[k]===x.id?"selected":""} ${d.eq[1-k]===x.id?"disabled":""}>${esc(x.nom)}${busy(x.id,d)?` (déjà dans « ${esc(tName(busy(x.id,d)))} »)`:""}</option>`).join("")}</select></label>`).join("")}</div>
   <div class="grid2">${TYPES.length?`<label class="f">Type d'intervention<select id="td-type">${optionsTypes(d.type||"")}</select></label>`:""}<label class="f">Départ du dépôt<input type="time" id="td-depart" value="${esc(d.depart||"")}" placeholder="${DEPART_DEFAUT}"></label></div>
   ${mod?"":`<span class="vis">${I.cal}${d.date?`Prévue le ${fdate(d.date)} · <button class="btn ghost sm" style="text-decoration:underline;color:var(--sp);min-height:0;padding:0" data-act="unplan">retirer du planning</button>`:"Pas encore planifiée : vous pourrez la poser sur un jour depuis le Planning."}</span>`}
   <span class="vis">${I.users}Camion et équipe visibles sur le téléphone du chauffeur.</span>
   <label class="f">Déchetterie en fin de tournée<select id="td-dech"><option value="">Aucune, retour direct au dépôt</option>${DECH.map(x=>`<option value="${x.id}" ${x.id===d.dech?"selected":""}>${esc(x.nom)}${d.date&&ouvertureJour(x,d.date)?" · "+esc(ouvertureJour(x,d.date)):""}</option>`).join("")}</select></label>
   ${alH.map(m=>`<span class="vis" style="color:var(--warn)">${I.warn}${esc(m)}</span>`).join("")}
   ${sel.length&&proposeDech(sel,d.date)?`<span class="vis">${I.bin}Proposée par les fiches : ${esc(D(proposeDech(sel,d.date)).nom)}${d.dech!==proposeDech(sel,d.date)?` · <button class="btn ghost sm" style="text-decoration:underline;color:var(--sp);min-height:0;padding:0" data-act="useProp">utiliser celle-ci</button>`:""}</span>`:""}</div>
  <div class="card"><div class="between"><h3>Clients</h3><span class="row"><label class="btn sm" for="phTour" title="Chaque document lu devient une fiche, ajoutée à cette tournée">${I.cam}Photo ou PDF</label><input type="file" id="phTour" accept="image/*,application/pdf" multiple hidden><span class="chip sp">${sel.length} choisi${sel.length>1?"s":""}</span></span></div>
   ${chargeCarte()}${S.lecture?`<span class="vis">${I.clock}${esc(S.lecture)}</span>`:""}
   <div class="search">${I.search}<input type="search" id="tpq" placeholder="Chercher un client, une commune" value="${esc(S.tpq)}" autocomplete="off"></div>
   ${filtrePick(list,d)}
   <ul class="pick">${list.map(f=>{const o=other(f.id);return `<li><label><input type="checkbox" data-pick="${f.id}" ${d.sel.has(f.id)?"checked":""}><span><b>${esc(fullName(f))}</b> ${typeChip(f.type_id,true)}<br><span class="small muted">${esc(f.ville)}${o?` · déjà dans « ${esc(tName(o))} » (${esc(CHn(o.ch))})`:""}</span></span></label></li>`}).join("")}</ul></div>
 </div>
 <div style="display:flex;flex-direction:column;gap:14px;min-width:0">
  ${sel.length?`<div class="card"><div class="stats"><div class="stat"><b>${sel.length}</b><span>Clients</span></div><div class="stat"><b>${nb(km(full))}</b><span>km</span></div><div class="stat"><b>${fdur(duree(full,tt))}</b><span>Durée estimée</span></div>${old&&old.parti?`<div class="stat"><b>${heureDe(old.parti)}</b><span>Parti du dépôt</span></div>`:""}${old&&kmReel(old)!=null?`<div class="stat"><b>${nb(kmReel(old))}</b><span>km au compteur (${nb(old.kmDep)} → ${nb(old.kmRet)})</span></div>`:""}${old&&old.rentre?`<div class="stat"><b>${heureDe(old.rentre)}</b><span>Rentré${tempsReel(old)?` · ${fdur(tempsReel(old))}`:""}</span></div>`:`<div class="stat"><b>${hfr(pas.retour)}</b><span>Retour au dépôt${old&&old.parti?" (estimé)":""}</span></div>`}${old&&partie(old)?`<div class="stat"><b>${Object.keys(old.st).length}/${old.ids.length}</b><span>Traités</span></div>`:""}</div>
   <div class="map" style="height:300px">${mapSVG(full,{h:300,st:old?old.st:null})}</div>
   ${d.calc?`<span class="vis">${I.clock}${esc(d.calc)}</span>`:""}${d.alerte?`<span class="vis" style="color:var(--warn)">${I.warn}${esc(d.alerte)}</span>`:""}${aPos(DEPOT)?"":`<p class="note">Réglez l'adresse du dépôt dans <button class="btn ghost sm" style="text-decoration:underline;color:var(--sp);min-height:0;padding:0" data-nav="compte">Compte</button> pour calculer l'ordre de passage.</p>`}
   <div class="between"><span class="small muted">${d.manuel?"Ordre choisi à la main.":"Ordre calculé automatiquement."}${ord.length>1?" Glissez une étape pour la déplacer.":""}</span>${ord.length>1?`<button class="btn sm" data-act="autoOrd" title="Recalcule le meilleur ordre de passage">${I.route}Remettre en ordre</button>`:""}</div>
   <ol class="steps" data-glisse>${full.map((id,j)=>{const g=G(id),s=old&&old.st[id],fl=g.isDech||ord.length<2?"":`<span class="mv"><button class="btn ghost sm" data-act="mvStop" data-i="${j}" data-n="-1" aria-label="Monter" ${j?"":"disabled"}>▲</button><button class="btn ghost sm" data-act="mvStop" data-i="${j}" data-n="1" aria-label="Descendre" ${j<ord.length-1?"":"disabled"}>▼</button></span>`;return `<li${g.isDech||ord.length<2?"":` data-etape="${id}"`}>${g.isDech||ord.length<2?"<span></span>":`<span class="poignee" aria-hidden="true" title="Glisser pour déplacer">⠿</span>`}<span class="k ${stCl(s)}" ${g.isDech&&!s?'style="background:var(--info);border-radius:6px"':""}>${g.isDech?"Dé":j+1}</span><span class="go" style="cursor:default"><b>${esc(g.isDech?g.nom:fullName(g))}</b><span><span class="eta" title="Arrivée prévue">${pas[id]?hfr(pas[id].arrivee):""}</span>${esc(g.adr)}, ${esc(g.ville)}${aPos(g)?"":' · <b style="color:var(--warn)">position inconnue</b>'}</span></span><span class="row" style="gap:4px;flex-wrap:nowrap">${old?boutonPreuve(old.id,id)+boutonSaisie(old,id):""}${s?`<span class="chip ${stCl(s)}" ${s==="saute"&&old.motifs&&old.motifs[id]?`title="${esc(old.motifs[id])}"`:""}>${ST_LIB[s]}${s==="saute"&&old.motifs&&old.motifs[id]?` : ${esc(old.motifs[id])}`:""}</span>`:""}${fl}</span></li>`}).join("")}</ol></div>`:`<div class="empty">Cochez des clients : l'ordre de passage se calcule tout seul.</div>`}
 </div></div>
 <div class="sticky-actions">${old&&!mod&&partie(old)?`<button class="btn ghost" data-act="voirSynth" data-id="${old.id}">${I.doc}Fiche de synthèse</button>`:""}${old?`<button class="btn ghost danger" data-act="delTour">${I.trash}Supprimer</button>${mod?"":`<button class="btn ghost" data-act="dupTour">${I.copy}Dupliquer</button>`}`:""}${!mod&&sel.length&&BASE_0012?`<button class="btn ghost" data-act="versModele" title="Garder cette tournée comme modèle à relancer">${I.copy}En faire une tournée type</button>`:""}<span class="grow"></span>
  ${mod?`${old?`<button class="btn" data-act="lancerModele" data-id="${old.id}">${I.route}Lancer une tournée</button>`:""}<button class="btn pri" data-act="saveTour" data-s="0" ${sel.length&&!S.busy?"":"disabled"}>Enregistrer la tournée type</button></div>`:`
  <button class="btn" data-act="saveTour" data-s="0" ${sel.length&&!S.busy?"":"disabled"}>Enregistrer</button>${d.date&&d.ch&&d.cam?`<button class="btn pri" data-act="saveTour" data-s="1" ${sel.length&&!S.busy?"":"disabled"}>${old&&partie(old)?"Mettre à jour chez":"Envoyer à"} ${esc(CHn(d.ch))}</button>`:`<span class="small muted">Pour envoyer : ${[!d.date&&"un jour",!d.cam&&"un camion",!d.ch&&"un chauffeur"].filter(Boolean).join(", ")}</span>`}</div>`}`}

/* ---------- chauffeurs ---------- */
function chauffeurs(){
 const q=S.cq.toLowerCase(),rows=CH.filter(c=>!q||(c.nom+" "+c.tel).toLowerCase().includes(q));
 return `<div class="head"><div><h2>Équipe et camions</h2><p class="lead small">Chaque tournée part avec un camion, un chauffeur et un ou deux équipiers. Seul le chauffeur se connecte à l'appli, avec son nom et son code. Chauffeurs : ${surLimite(CH.length,limiteChauffeurs())}. Camions : ${surLimite(CAM.length,limiteCamions())}.</p></div><div class="row"><button class="btn" data-act="newCam">${I.plus}Camion</button><button class="btn" data-act="newEq">${I.plus}Équipier</button><button class="btn pri" data-act="newCh">${I.plus}Chauffeur</button></div></div>
 <div class="tool"><div class="search">${I.search}<input type="search" id="cq" placeholder="Nom ou téléphone" value="${esc(S.cq)}" autocomplete="off"></div></div>
 <h3>Chauffeurs</h3>
 <div class="tblw"><table class="dt"><thead><tr><th>Nom</th><th>Téléphone</th><th>Code d'accès</th><th>Tournées à venir</th><th class="hm">Dernière tournée</th></tr></thead>
 <tbody>${rows.map(c=>{const up=TOURS.filter(t=>t.ch===c.id&&upcoming(t)),last=TOURS.filter(t=>t.ch===c.id&&!upcoming(t)).sort((a,b)=>b.date.localeCompare(a.date))[0];
  return `<tr data-ch="${c.id}"><td class="lead1"><b>${esc(c.nom)}</b></td><td class="mono nw">${esc(c.tel)}</td><td class="mono">••••</td><td><span class="chips">${up.length?up.map(t=>`<span class="chip">${fdate(t.date)} · ${esc(tName(t))}</span>`).join(""):'<span class="chip">Aucune</span>'}</span></td><td class="hm small">${last?`${fdate(last.date)} · ${esc(last.nom)}`:'<span class="muted">—</span>'}</td></tr>`}).join("")}</tbody></table></div>
 <h3 style="margin-top:8px">Équipiers</h3>
 <div class="tblw"><table class="dt"><thead><tr><th>Nom</th><th>Téléphone</th><th>Tournées à venir</th></tr></thead>
 <tbody>${EQ.filter(x=>!q||(x.nom+" "+x.tel).toLowerCase().includes(q)).map(x=>{const up=TOURS.filter(t=>(t.eq||[]).includes(x.id)&&upcoming(t));
  return `<tr data-eq="${x.id}"><td class="lead1"><b>${esc(x.nom)}</b></td><td class="mono nw">${esc(x.tel)}</td><td><span class="chips">${up.length?up.map(t=>`<span class="chip">${fdate(t.date)} · ${esc(tName(t))}</span>`).join(""):'<span class="chip">Aucune</span>'}</span></td></tr>`}).join("")}</tbody></table></div>
 <h3 style="margin-top:8px">Camions</h3>
 <div class="tblw"><table class="dt"><thead><tr><th>Camion</th><th>Modèle</th><th>Immatriculation</th><th>Tournées à venir</th></tr></thead>
 <tbody>${CAM.map(c=>{const up=TOURS.filter(t=>t.cam===c.id&&upcoming(t)).sort((a,b)=>a.date.localeCompare(b.date));
  return `<tr data-cam="${c.id}"><td class="lead1"><b>${esc(c.nom)}</b></td><td>${esc(c.desc)}</td><td class="mono nw">${esc(c.immat)}</td><td><span class="chips">${up.length?up.map(t=>`<span class="chip">${fdate(t.date)} · ${esc(tName(t))}</span>`).join(""):'<span class="chip">Aucune</span>'}</span></td></tr>`}).join("")}</tbody></table></div>`}
function camPanel(){const c=S.form,isNew=!CAM.find(x=>x.id===c.id);const fl=(k,l,ph="")=>`<label class="f">${l}<input type="text" id="k-${k}" value="${esc(c[k])}" placeholder="${ph}" autocomplete="off"></label>`;
 return `<div class="scrim" data-act="closePanel"></div><aside class="panel" role="dialog" aria-modal="true" aria-label="Camion">
 <div class="ph"><h2 class="grow">${isNew?"Nouveau camion":esc(c.nom)}</h2><button class="btn ghost" data-act="closePanel" aria-label="Fermer">${I.x}</button></div>
 <div class="pb"><div class="card">${fl("nom","Nom court","ex. R4")}${fl("desc","Modèle","ex. Renault benne 19 t")}${fl("immat","Immatriculation","AA-123-AA")}</div>
  ${(()=>{const v={...GABARIT,...(COMPTE.entreprise.vehicule||{}),...(c.veh||{})},g=(k,l)=>`<label class="f">${l}<input type="text" id="k-${k}" value="${esc(v[k])}" inputmode="decimal" autocomplete="off"></label>`;
   return `<div class="card"><h3>Gabarit pour les itinéraires</h3><p class="small muted">Sert à éviter les ponts bas, les rues étroites et les limites de poids. Utilitaire : jusqu'à 3,5 t.</p>
   <label class="f">Type<select id="k-type"><option value="utilitaire" ${v.type!=="poids_lourd"?"selected":""}>Utilitaire (≤ 3,5 t)</option><option value="poids_lourd" ${v.type==="poids_lourd"?"selected":""}>Poids lourd</option></select></label>
   <div class="grid2">${g("hauteur","Hauteur (m)")}${g("largeur","Largeur (m)")}${g("longueur","Longueur (m)")}${g("poids","Poids total (t)")}</div></div>`})()}
  ${S.confirm?`<div class="confirm"><span class="grow">Retirer ce camion ? Ses tournées passeront sans camion.</span><button class="btn sm" data-act="noDel">Garder</button><button class="btn sm danger" data-act="yesDelCam">Retirer</button></div>`:""}</div>
 <div class="pf">${isNew?"":`<button class="btn ghost danger" data-act="askDel">${I.trash}Retirer</button>`}<span class="sp"></span><button class="btn" data-act="closePanel">Annuler</button><button class="btn pri" data-act="saveCam">Enregistrer</button></div></aside>`}
function eqPanel(){const c=S.form,isNew=!EQ.find(x=>x.id===c.id);
 return `<div class="scrim" data-act="closePanel"></div><aside class="panel" role="dialog" aria-modal="true" aria-label="Équipier">
 <div class="ph"><h2 class="grow">${isNew?"Nouvel équipier":esc(c.nom)}</h2><button class="btn ghost" data-act="closePanel" aria-label="Fermer">${I.x}</button></div>
 <div class="pb"><div class="card"><label class="f">Nom affiché<input type="text" id="e-nom" value="${esc(c.nom)}"></label><label class="f">Téléphone<input type="tel" id="e-tel" value="${esc(c.tel)}"></label>
  <p class="note">Un équipier n'a pas de compte. Son nom apparaît dans l'équipe de la tournée, sur le téléphone du chauffeur.</p></div>
  ${S.confirm?`<div class="confirm"><span class="grow">Retirer cet équipier ? Il sera enlevé des tournées.</span><button class="btn sm" data-act="noDel">Garder</button><button class="btn sm danger" data-act="yesDelEq">Retirer</button></div>`:""}</div>
 <div class="pf">${isNew?"":`<button class="btn ghost danger" data-act="askDel">${I.trash}Retirer</button>`}<span class="sp"></span><button class="btn" data-act="closePanel">Annuler</button><button class="btn pri" data-act="saveEq">Enregistrer</button></div></aside>`}
function chPanel(){const c=S.form,isNew=!CH.find(x=>x.id===c.id);
 return `<div class="scrim" data-act="closePanel"></div><aside class="panel" role="dialog" aria-modal="true" aria-label="Chauffeur">
 <div class="ph"><h2 class="grow">${isNew?"Nouveau chauffeur":esc(c.nom)}</h2><button class="btn ghost" data-act="closePanel" aria-label="Fermer">${I.x}</button></div>
 <div class="pb"><div class="card"><label class="f">Nom affiché<input type="text" id="c-nom" value="${esc(c.nom)}"></label><label class="f">Téléphone<input type="tel" id="c-tel" value="${esc(c.tel)}"></label>
  <label class="f">Code d'accès (4 chiffres)<input type="text" id="c-code" class="mono" value="${esc(c.code)}" inputmode="numeric" maxlength="4"></label><button class="btn sm" style="align-self:flex-start" data-act="genCode">Générer un nouveau code</button>
  <p class="note">Donnez ce code au chauffeur. Sur son téléphone, il ouvre <b>${esc(location.origin)}/chauffeur/</b>, tape le code entreprise <b class="mono">${esc(COMPTE.entreprise.code)}</b>, choisit son nom puis ce code. Il ne voit que les tournées qui lui sont envoyées, jamais les fiches complètes ni les notes internes.</p></div>
  ${S.confirm?`<div class="confirm"><span class="grow">Supprimer ce chauffeur ? Ses tournées passeront sans chauffeur.</span><button class="btn sm" data-act="noDel">Garder</button><button class="btn sm danger" data-act="yesDelCh">Supprimer</button></div>`:""}</div>
 <div class="pf">${isNew?"":`<button class="btn ghost danger" data-act="askDel">${I.trash}Supprimer</button>`}<span class="sp"></span><button class="btn" data-act="closePanel">Annuler</button><button class="btn pri" data-act="saveCh">Enregistrer</button></div></aside>`}

/* ---------- déchetteries ---------- */
function dechPanel(){const d=S.form,isNew=!D(d.id);const fl=(k,l,ph="")=>`<label class="f">${l}<input type="text" id="d-${k}" value="${esc(d[k])}" placeholder="${ph}" autocomplete="off"></label>`;
 // Depuis l'onglet Déchetteries : pas de voile, la carte et la liste restent visibles et cliquables à côté de la fiche.
 const clair=S.view==="dech";
 return `${clair?"":`<div class="scrim" data-act="closePanel"></div>`}<aside class="panel${clair?" clair":""}" role="dialog" aria-modal="${clair?"false":"true"}" aria-label="Déchetterie">
 <div class="ph"><h2 class="grow">${isNew?"Nouvelle déchetterie":esc(d.nom)}</h2><button class="btn ghost" data-act="closePanel" aria-label="Fermer">${I.x}</button></div>
 <div class="pb"><div class="card"><label class="f">Rechercher le lieu<input type="search" id="d-cherche" data-lieu="d" placeholder="Nom ou adresse, ex. déchetterie Montereau" autocomplete="off"></label>
  <span class="small muted">Choisissez une proposition : le nom, l'adresse et la position se remplissent seuls.</span><input type="hidden" id="d-lat"><input type="hidden" id="d-lon"></div>
 <div class="card">${fl("nom","Nom","ex. Déchetterie de Vernou")}${fl("adr","N° et rue").replace("<input ",'<input data-adr="d" data-lat="d-lat" data-lon="d-lon" ')}<div class="grid2">${fl("cp","Code postal")}${fl("ville","Commune")}</div>${fl("tel","Téléphone","facultatif")}</div>
 <div class="card"><h3>Horaires d'ouverture</h3>${horairesEditeur(d.horaires)}</div>
 <div class="card"><h3>Pour le chauffeur</h3><label class="f">Consignes<textarea id="d-infos" placeholder="Badge, quai, documents à présenter…">${esc(d.infos)}</textarea></label></div>
 ${S.confirm?`<div class="confirm"><span class="grow">Supprimer cette déchetterie ? Les fiches liées prendront la plus proche.</span><button class="btn sm" data-act="noDel">Garder</button><button class="btn sm danger" data-act="yesDelDech">Supprimer</button></div>`:""}</div>
 <div class="pf">${isNew?"":`<button class="btn ghost danger" data-act="askDel">${I.trash}<span class="lbl">Supprimer</span></button>`}<span class="sp"></span><button class="btn" data-act="closePanel">Annuler</button><button class="btn pri" data-act="saveDech">Enregistrer</button></div></aside>`}

/* ---------- import ---------- */
const FIELDS=[["","Ne pas importer"],["nom","Nom"],["prenom","Prénom"],["tel","Téléphone"],["email","E-mail"],["adr","Adresse"],["cp","Code postal"],["ville","Commune"],["infos","Infos chauffeur"],["notes","Notes internes"]];
const parTel=()=>{const m=new Map();F.forEach(f=>{const k=cleTel(f.tel);if(k.length>=9)m.set(k,f)});return m};
function importer(){
 if(S.imp&&S.imp.tab){const {tab,corresp}=S.imp,rows=lignesVersFiches(tab,corresp),idx=parTel();
  const dup=o=>idx.get(cleTel(o.tel));const nNew=rows.filter(o=>!dup(o)).length,nUp=rows.length-nNew;
  return `<button class="btn ghost sm" style="align-self:flex-start;padding-left:2px" data-act="impBack">← Fiches</button>
  <div class="head"><div><h2>Import Excel</h2><p class="lead small">${esc(tab.nom)} · ${tab.corps.length} ligne${tab.corps.length>1?"s":""}. Vérifiez à quoi correspond chaque colonne.</p></div></div>
  <div class="tblw"><table class="dt mapping" style="display:table"><thead style="display:table-header-group"><tr style="display:table-row">${tab.tete.map((h,i)=>`<th style="display:table-cell">${esc(h)||"Colonne "+(i+1)}<br><select class="map-sel" data-col="${i}" aria-label="Champ pour ${esc(h)}">${FIELDS.map(([k,l])=>`<option value="${k}" ${corresp[i]===k?"selected":""}>${l}</option>`).join("")}</select></th>`).join("")}<th style="display:table-cell">Résultat</th></tr></thead>
  <tbody>${tab.corps.slice(0,50).map(r=>{const o=lignesVersFiches({corps:[r]},corresp)[0];return `<tr style="display:table-row;cursor:default">${tab.tete.map((_,i)=>`<td style="display:table-cell">${esc(r[i])||'<span class="muted">—</span>'}</td>`).join("")}<td style="display:table-cell">${!o?'<span class="chip">Ignorée</span>':dup(o)?`<span class="chip info">Mise à jour de ${esc(fullName(dup(o)))}</span>`:'<span class="chip ok">Nouvelle fiche</span>'}</td></tr>`}).join("")}</tbody></table></div>
  ${tab.corps.length>50?`<p class="small muted">Aperçu des 50 premières lignes.</p>`:""}
  <p class="note">Une ligne dont le téléphone existe déjà met à jour la fiche au lieu de créer un doublon. Les adresses sont ensuite placées sur la carte automatiquement.</p>
  <div class="row end"><button class="btn" data-act="impBack">Annuler</button><button class="btn pri" data-act="impXls" ${rows.length&&!S.busy?"":"disabled"}>Importer : ${nNew} nouvelle${nNew>1?"s":""}, ${nUp} mise${nUp>1?"s":""} à jour</button></div>`}
 return `<div class="head"><div><h2>Importer des fiches</h2><p class="lead small">Ajoutez des clients en masse, ou des fiches à partir de photos ou de PDF.</p></div></div>
 <div class="imp">
  <label for="phIn">${I.cam}<b>Photo ou PDF</b><span class="small muted">Une fiche papier, un courrier, un bon. Lu sur votre appareil. Les champs lus sont à vérifier avant d'enregistrer.</span><span class="btn sm">Choisir des fichiers</span><input type="file" id="phIn" accept="image/*,application/pdf" multiple hidden></label>
  <label for="xlIn">${I.xls}<b>Tableau Excel</b><span class="small muted">Une ligne par client (.xlsx, .xls, .ods, .csv). Les colonnes sont reconnues automatiquement et modifiables.</span><span class="btn sm">Choisir un fichier</span><input type="file" id="xlIn" accept=".xlsx,.xls,.ods,.csv" hidden></label>
  <div class="box" data-act="newFiche">${I.pen}<b>Saisie manuelle</b><span class="small muted">Quand un particulier appelle : nom, prénom, téléphone, e-mail, adresse, infos.</span><span class="btn sm">Nouvelle fiche</span></div>
 </div>
 ${S.lecture?`<div class="card"><span class="vis">${I.clock}${esc(S.lecture)}</span></div>`:""}`}

/* ---------- ordre de passage (asynchrone : matrice routière + solveur WebAssembly) ---------- */
let OPT=null;const optimiseur=()=>OPT||(OPT=import("/lib/optimise.js"));
const GABARIT={type:"utilitaire",hauteur:3.4,largeur:2.2,longueur:7,poids:3.5};
/** Gabarit pour l'itinéraire : celui du camion de la tournée, sinon l'ancien gabarit unique du compte. */
const vehicule=camId=>{const c=camId&&CAM.find(x=>x.id===camId);return(c&&c.veh)||COMPTE.entreprise.vehicule||undefined};
function ordreCourant(d,sel){const set=new Set(sel),o=(d.ord||[]).filter(id=>set.has(id));sel.forEach(id=>{if(!o.includes(id))o.push(id)});return o}
/** Calcule l'ordre (et le tracé routier) de ces fiches, fin à la déchetterie si elle est choisie. */
async function calculerTournee(ids,dechId,camId){
 if(!aPos(DEPOT))return{ordre:ids,trace:[],alerte:"Dépôt sans position : ordre non optimisé."};
 const m=await optimiseur(),fin=dechId&&D(dechId)&&aPos(D(dechId))?D(dechId):null;
 const arrets=ids.map(G).filter(Boolean).map(f=>({id:f.id,lat:f.lat,lon:f.lon}));
 const r=await m.ordonner({depot:DEPOT,arrets,fin:fin&&{id:fin.id,lat:fin.lat,lon:fin.lon},vehicule:vehicule(camId),serveur:CONFIG.routage});
 return{ordre:r.ordre,trace:await tracerOrdre(r.ordre,dechId,camId),alerte:r.alerte}}
/** Tracé routier d'un ordre donné (ordre choisi à la main), sans le réordonner. */
async function tracerOrdre(ids,dechId,camId){if(!aPos(DEPOT))return[];
 const m=await optimiseur(),fin=dechId&&D(dechId)&&aPos(D(dechId))?D(dechId):null;
 const pts=ids.map(G).filter(aPos);const trace=await m.tracer({seq:[DEPOT,...pts,...(fin?[fin]:[]),DEPOT],vehicule:vehicule(camId),serveur:CONFIG.routage});
 retenirTrace(trace);return trace}
let calcN=0,calcT=null;
function recalculer(){const d=S.td;if(!d)return;clearTimeout(calcT);const sel=[...d.sel];if(!sel.length){d.ord=[];d.calc="";return}
 d.calc="Calcul de l'itinéraire routier…";calcT=setTimeout(async()=>{const n=++calcN;
  try{if(d.manuel){const o=ordreCourant(d,sel),trace=await tracerOrdre(o,d.dech,d.cam);if(n!==calcN||S.td!==d)return;d.ord=o;d.trace=trace;d.alerte=""}
   else{const r=await calculerTournee(sel,d.dech,d.cam);if(n!==calcN||S.td!==d)return;d.ord=r.ordre;d.trace=r.trace;d.alerte=r.alerte}
   d.calc="";d.cle=sel.slice().sort().join()+"|"+d.dech+"|"+d.cam+(d.manuel?"|"+d.ord.join():"")}
  catch(e){if(n!==calcN)return;d.calc="";d.alerte="Calcul impossible : "+e.message}
  if(S.view==="tedit"&&S.td===d){const y=scrollY;render();scrollTo({top:y})}},450)}

/* ---------- enregistrement ---------- */
async function enr(fn,ok){S.busy=true;try{await fn();if(ok)toast(ok);return true}catch(e){console.error(e);toast(messageErreur(e),4500);await recharger();return false}finally{S.busy=false;render()}}
async function recharger(){try{await chargerCompte();if(COMPTE)await chargerTout()}catch(e){console.error(e)}}
async function placerFiche(f,force){if(!force&&aPos(f))return;if(horsLigne())return;const q=requeteAdresse(f);if(q.length<4)return;
 try{const r=await geocoder(q,DEPOT);if(r){f.lat=r.lat;f.lon=r.lon;if(!f.cp&&r.cp)f.cp=r.cp;if(!f.ville&&r.ville)f.ville=r.ville}}catch(e){toast(e.message)}}
/** Place en arrière-plan les fiches importées sans position. */
async function placerEnFond(ids){const fs=ids.map(G).filter(f=>f&&!aPos(f));let n=0;
 for(const f of fs){S.lecture=`Placement des adresses sur la carte… ${++n}/${fs.length}`;if(!S.panel&&(S.view==="import"||S.view==="fiches"))render();
  await placerFiche(f,true);if(aPos(f)){if(!f.dech)f.dech=nearestDech(f);try{await sauver("fiches",f)}catch(e){}}}
 S.lecture="";if(!S.panel)render();const ko=fs.filter(f=>!aPos(f)).length;if(fs.length)toast(ko?`${fs.length-ko} adresse${fs.length-ko>1?"s":""} placée${fs.length-ko>1?"s":""}, ${ko} introuvable${ko>1?"s":""}`:"Adresses placées sur la carte")}

/* ---------- lecture des photos et PDF ---------- */
/** Lit un fichier (photo ou PDF) et renvoie les fiches trouvées. maj(etape, avancement 0..1) suit la progression. */
async function lireDocument(f,nom,maj){let pages=[];
 if(/pdf$/i.test(f.type)||/\.pdf$/i.test(nom)){maj("Lecture du PDF",.1);pages=(await textePdf(await f.arrayBuffer(),m=>{const x=/page (\d+)\/(\d+)/.exec(m);maj("Lecture du PDF, "+m,x?.1+.6*(+x[1]-1)/+x[2]:null)})).pages}
 else if(/heic|heif/i.test(f.type)||/\.hei[cf]$/i.test(nom))throw new Error("format HEIC : réglez l'appareil photo en « Le plus compatible » (JPEG)");
 else{let best=null;const rot=[0,90,270,180];
  for(const [j,r] of rot.entries()){const base=j/rot.length*.7;maj(r?"Lecture de la photo (tournée de "+r+"°)":"Lecture de la photo",base);
   const {texte,conf}=await ocrDetail(await imagePourOcr(f,r),m=>maj(/pr[ée]paration/i.test(m)?"Préparation de la lecture (première fois)":null),x=>maj(null,base+x*.7/rot.length));
   const fi=ficheDepuisTexte(texte),note=conf+15*[fi.tel,fi.adr,fi.cp,fi.nom].filter(Boolean).length;if(!best||note>best.note)best={texte,note};if(fi.adr&&fi.tel&&conf>=65)break}
  pages=[best.texte]}
 return pages.filter(t=>t&&t.trim().length>10).map(t=>({...blank(),...ficheDepuisTexte(t),_texte:t}))}
/** Enregistre les fiches lues : réutilise une fiche connue (même téléphone), sinon l'enregistre même incomplète
 * (« À compléter », à corriger ensuite dans la liste). Renvoie les fiches à mettre dans la tournée. */
async function enregistrerLus(lus,idx,bilan,maj,type){const prises=[],neuves=[],completees=[];
 if(!lus.length)bilan.vides++;
 for(const l of lus){const cle=cleTel(l.tel),ex=cle.length>=9&&idx.get(cle);
  if(ex){if(!prises.includes(ex)){prises.push(ex);bilan.connues++}
   // Fiche connue : les champs du type lus sur ce nouveau document la complètent (nouvelle intervention, même client).
   const ty=ex.type_id||type,dn=ty?champsDepuisTexte(l._texte,champsDe(ty)):{};
   if(Object.keys(dn).length||(!ex.type_id&&type)){ex.type_id=ty;ex.donnees={...(ex.donnees||{}),...dn};if(!completees.includes(ex))completees.push(ex)}
   continue}
  if(!l.nom)l.nom=l.ville?"À compléter ("+l.ville+")":"À compléter";if(type&&!l.type_id)l.type_id=type;
  if(l.type_id)l.donnees={...champsDepuisTexte(l._texte,champsDe(l.type_id)),...(l.donnees||{})};delete l._texte;
  neuves.push(l);prises.push(l);if(cle.length>=9)idx.set(cle,l)}
 for(const [j,o] of neuves.entries()){maj(`Placement sur la carte${neuves.length>1?` (${j+1}/${neuves.length})`:""}`,.75+.2*j/neuves.length);
  if(o.adr||o.ville)await placerFiche(o,true);if(aPos(o))o.dech=nearestDech(o);else if(horsLigne())bilan.plus=(bilan.plus||0)+1;else bilan.ko++}
 if(neuves.length){maj("Enregistrement",.97);await sauverPlusieurs("fiches",neuves);F.unshift(...neuves);bilan.neuves+=neuves.length}
 if(completees.length)await sauverPlusieurs("fiches",completees);
 return prises}
function bilanTexte(b){const parts=[];
 if(b.neuves)parts.push(`${b.neuves} fiche${b.neuves>1?"s":""} enregistrée${b.neuves>1?"s":""}`);
 if(b.connues)parts.push(`${b.connues} déjà connue${b.connues>1?"s":""}`);
 if(b.ko)parts.push(`${b.ko} adresse${b.ko>1?"s":""} à vérifier`);
 if(b.plus)parts.push(`${b.plus} adresse${b.plus>1?"s":""} placée${b.plus>1?"s":""} sur la carte au retour du réseau`);
 if(b.vides)parts.push(`${b.vides} fichier${b.vides>1?"s":""} sans texte lisible`);
 return parts.join(", ")}
/** Lecture sur cet appareil (onglet Fiches, ou tournée quand la base n'a pas encore la file d'import). */
async function lireFichiers(files,pourTour){files=[...files];const N=files.length;
 Suivi.evenement("import_documents",{fichiers:N,pdf:files.filter(f=>/pdf/i.test(f.type)).length,tournee:!!pourTour});
 S.imp=null;const d=pourTour&&S.td?S.td:null;S.view=d?"tedit":"fiches";
 const ch=S.charge={total:N,k:0,nom:"",etape:"Préparation",sous:0};const maj=(etape,sous)=>{if(etape)ch.etape=etape;if(sous!=null)ch.sous=Math.max(0,Math.min(1,sous));if(!S.panel)render()};
 const veille=await garderEveille();
 let tour=null;
 const poserTour=async fini=>{if(!tour)return;tour.ids=F.filter(f=>d.sel.has(f.id)).map(f=>f.id);tour.dech=d.dech;
  tour.imp=fini?null:{etat:"lecture",fait:ch.k,total:N,etape:ch.etape,maj:new Date().toISOString()};try{await sauver("tournees",tour)}catch(e){console.error(e)}};
 if(d){tour=tourPourImport(d);await poserTour(false)}
 const idx=parTel(),bilan={neuves:0,connues:0,ko:0,vides:0};
 for(const [k,f] of files.entries()){const nom=f.name||"photo";ch.k=k;ch.nom=nom;maj("Lecture",0);
  let lus=[];try{lus=await lireDocument(f,nom,maj)}catch(e){toast(`« ${nom} » : ${e.message}`,4500)}
  try{const prises=await enregistrerLus(lus,idx,bilan,maj,d&&d.type);if(d&&prises.length){prises.forEach(x=>d.sel.add(x.id));if(d.dechAuto)d.dech=proposeDech([...d.sel],d.date)}}catch(e){toast(messageErreur(e),4500)}
  ch.k=k+1;maj("Fichier lu",0);if(tour)await poserTour(false)}
 S.charge=null;veille();
 if(d){recalculer();await poserTour(true)}
 toast((bilanTexte(bilan)||"Aucune fiche lue dans ces fichiers")+".",5000);render()}
/** Tournée de l'éditeur, créée en base si elle n'existe pas encore. */
function tourPourImport(d){try{readTd()}catch(e){}
 let t=d.id&&T(d.id);if(!t){t={id:uid(),nom:"",type:d.type||"",depart:d.depart||"",cam:d.cam,date:d.date,ch:d.ch,eq:d.eq,dech:d.dech,ids:[],st:{},i:0,trace:[],envoyee:false,prog:""};d.id=t.id;TOURS.push(t)}
 return t}
/** Empêche l'écran de se mettre en veille pendant un import (iOS 16.4+, Android). Renvoie la fonction qui libère. */
async function garderEveille(){try{if(navigator.wakeLock){let v=await navigator.wakeLock.request("screen");
  const reprise=async()=>{if(document.visibilityState==="visible"&&v&&v.released)try{v=await navigator.wakeLock.request("screen")}catch(e){}};
  document.addEventListener("visibilitychange",reprise);return()=>{document.removeEventListener("visibilitychange",reprise);try{v.release()}catch(e){}}}}catch(e){}return()=>{}}
/** Carte de progression de l'import : fichier en cours, étape, barre globale. */
function chargeCarte(){const c=S.charge;if(!c)return"";const pc=Math.round(100*Math.min(1,(c.k+c.sous)/c.total));
 return `<div class="card charge" role="status" aria-live="polite"><div class="between"><b>${c.titre?esc(c.titre):`Import ${Math.min(c.k+1,c.total)}/${c.total}${c.nom?` · ${esc(c.nom)}`:""}`}</b><span class="mono small" style="white-space:nowrap">${pc} %</span></div>
 <div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i style="width:${pc}%"></i></div>
 <span class="vis small">${I.clock}${esc(c.etape)}…</span></div>`}
function suivanteLue(){if(S.file.length){S.form=S.file.shift();S.panel="fiche";S.confirm=false}else S.panel=null}

/* ---------- actions ---------- */
function go(fn){fn();render();scrollTo({top:0})}
function keepFocus(id,fn){const e=$("#"+id),p=e?.selectionStart;fn();render();const n=$("#"+id);if(n){n.focus();try{n.setSelectionRange(p,p)}catch(_){}}}
const blank=()=>({id:uid(),nom:"",prenom:"",tel:"",email:"",adr:"",cp:"",ville:"",infos:"",notes:"",dech:"",cree:new Date().toISOString(),lat:null,lon:null,type_id:"",donnees:{}});
function readTd(){const d=S.td;if($("#td-modele"))d.modele=$("#td-modele").value.trim();if($("#td-type"))d.type=$("#td-type").value;if($("#td-depart"))d.depart=$("#td-depart").value;d.date=$("#td-date").value;d.ch=$("#td-ch").value;d.dech=$("#td-dech").value;d.cam=$("#td-cam").value;d.eq=[$("#td-eq0").value,$("#td-eq1").value].filter(Boolean)}
function openTourEditor(t){S.td=t?{id:t.id,nom:t.nom,modele:t.modele||"",estModele:!!t.modele,type:t.type||"",depart:t.depart||"",cam:t.cam||"",date:t.date,ch:t.ch,eq:[...(t.eq||[])],dech:t.dech||"",dechAuto:false,sel:new Set(t.ids),ord:[...t.ids],trace:t.trace,cle:t.ids.slice().sort().join()+"|"+(t.dech||"")+"|"+(t.cam||"")}
 :{id:null,nom:"",type:"",depart:"",cam:"",date:S.view==="planning"?S.pday:"",ch:CH[0]?.id||"",eq:[],dech:"",dechAuto:true,sel:new Set(),ord:[]};S.back=S.view==="planning"?"planning":"tournees";S.tpq="";S.tpy="";S.view="tedit"}
const lectureSeule=()=>{if(COMPTE.acces)return false;toast("Abonnement requis pour modifier les données.",3500);return true};
const ECRIT=new Set(["lancerModele","versModele","newModele","newType","saveType","archType","bulkDel","yesDel","saveFiche","saveTour","delTour","saveCam","yesDelCam","saveEq","yesDelEq","planOn","launchDay","unprog","saveCh","saveDech","yesDelDech","yesDelCh","impXls","newFiche","newTour","newTourDay","newCam","newEq","newCh","newDech","dup","dupTour"]);
let confirmer="";const deuxFois=(k,msg)=>{if(confirmer===k){confirmer="";return true}confirmer=k;toast(msg,3500);setTimeout(()=>{if(confirmer===k)confirmer=""},3500);return false};
document.addEventListener("click",async e=>{
 const nv=e.target.closest("[data-nav]");if(nv){go(()=>{S.view=nv.dataset.nav;S.back=null;S.tfo=false;S.panel=null;if(S.view==="import")S.imp=null});return}
 const so=e.target.closest("[data-sort]");if(so){const k=so.dataset.sort;S.sort=S.sort.k===k?{k,d:-S.sort.d}:{k,d:1};render();return}
 const ck=e.target.closest("[data-ck]");if(ck){ck.checked?S.sel.add(ck.dataset.ck):S.sel.delete(ck.dataset.ck);render();return}
 const el=e.target.closest("[data-act]");
 if(!el){if(!COMPTE)return;const r=e.target.closest("[data-row]");if(r){S.form={...G(r.dataset.row)};S.panel="fiche";S.confirm=false;render();return}
  const md=e.target.closest("[data-modele]");if(md){go(()=>openTourEditor(MODELES.find(x=>x.id===md.dataset.modele)));return}
  const tr=e.target.closest("[data-tour]");if(tr){go(()=>openTourEditor(T(tr.dataset.tour)));return}
  const dc=e.target.closest("[data-dech]");if(dc){S.form={...D(dc.dataset.dech)};S.panel="dech";S.confirm=false;render();return}
  const cm=e.target.closest("[data-cam]");if(cm){S.form={...CAM.find(c=>c.id===cm.dataset.cam)};S.panel="cam";S.confirm=false;render();return}
  const eq=e.target.closest("[data-eq]");if(eq){S.form={...EQ.find(c=>c.id===eq.dataset.eq)};S.panel="eq";S.confirm=false;render();return}
  const ch=e.target.closest("[data-ch]");if(ch){S.form={...CH.find(c=>c.id===ch.dataset.ch)};S.panel="chauffeur";S.confirm=false;render()}return}
 const a=el.dataset.act;
 if(S.busy&&ECRIT.has(a))return;
 if(COMPTE&&ECRIT.has(a)&&lectureSeule())return;
 if(await actionCompte(a,el))return;
 if(await actionDech(a,el))return;
 if(await actionActivites(a,el))return;
 switch(a){
  case "selAll":{const rows=ficheRows();el.checked?rows.forEach(f=>S.sel.add(f.id)):rows.forEach(f=>S.sel.delete(f.id));render();break}
  case "clearSel":S.sel.clear();render();break;
  case "bulkDel":{const ids=[...S.sel],n=ids.length;if(!deuxFois("bulk",`Touchez encore « Supprimer » pour effacer ${n} fiche${n>1?"s":""}.`))return;
   await enr(async()=>{await supprimer("fiches",ids);const set=new Set(ids);F=F.filter(f=>!set.has(f.id));[...TOURS,...MODELES].forEach(t=>{t.ids=t.ids.filter(i=>!set.has(i))});S.sel.clear()},`${n} fiche${n>1?"s":""} supprimée${n>1?"s":""}`);break}
  case "newFiche":S.form=blank();S.panel="fiche";S.confirm=false;render();break;
  case "closePanel":if(S.panel==="fiche"&&S.form._photo&&S.file.length){suivanteLue();render();break}S.panel=null;S.confirm=false;S.file=[];render();break;
  case "askDel":if(S.panel==="fiche")readPanel();S.confirm=true;render();break;
  case "noDel":S.confirm=false;render();break;
  case "yesDel":{const id=S.form.id;await enr(async()=>{await supprimer("fiches",id);F=F.filter(f=>f.id!==id);[...TOURS,...MODELES].forEach(t=>{t.ids=t.ids.filter(i=>i!==id);delete t.st[id]});S.sel.delete(id);S.panel=null;S.confirm=false},"Fiche supprimée");break}
  case "dup":readPanel();S.form={...S.form,id:uid(),prenom:S.form.prenom+" (copie)",cree:new Date().toISOString(),_photo:false};render();toast("Copie prête, à enregistrer");break;
  case "useExisting":{readPanel();const o=G(el.dataset.id),f=S.form;const m={...o};["nom","prenom","tel","email","adr","cp","ville","infos"].forEach(k=>{if(f[k])m[k]=f[k]});if(m.adr!==o.adr||m.cp!==o.cp||m.ville!==o.ville){m.lat=null;m.lon=null}S.form={...m,_photo:f._photo,_texte:f._texte,_src:f._src};render();break}
  case "saveFiche":{readPanel();const f=S.form;if(!f.nom||!f.adr){toast("Il faut au moins un nom et une adresse.");return}
   const ex=G(f.id),moved=!ex||!aPos(f)||ex.adr!==f.adr||ex.cp!==f.cp||ex.ville!==f.ville;
   await enr(async()=>{if(moved){f.lat=null;f.lon=null;await placerFiche(f,true)}if(!f.dech)f.dech=nearestDech(f);
    if(!f.type_id&&S.view==="tedit"&&S.td&&S.td.type)f.type_id=S.td.type;  // fiche créée depuis une tournée : type de la tournée
    const o={...f};delete o._photo;delete o._texte;delete o._src;await sauver("fiches",o);if(ex)Object.assign(ex,o);else F.unshift(o);
    if(S.view==="tedit"&&S.td){const d=S.td;d.sel.add(o.id);if(d.dechAuto)d.dech=proposeDech([...d.sel],d.date);recalculer()}
    toast(aPos(o)?"Fiche enregistrée":"Fiche enregistrée, adresse introuvable : vérifiez-la",3500);suivanteLue()});break}
  case "newTour":go(()=>openTourEditor(null));break;
  case "saveTour":{readTd();const d=S.td;if(el.dataset.s==="1"&&!(d.date&&d.cam&&d.ch)){toast("Il faut un jour, un camion et un chauffeur pour envoyer.");return}
   if(d.estModele&&!d.modele){toast("Donnez un nom à la tournée type.");$("#td-modele")?.focus();return}
   if(d.estModele){await enregistrerModele(d);break}
   const sel=F.filter(f=>d.sel.has(f.id)).map(f=>f.id);let ids=ordreCourant(d,sel);const cle=sel.slice().sort().join()+"|"+d.dech+"|"+d.cam+(d.manuel?"|"+ids.join():"");
   await enr(async()=>{let trace=d.trace||[];
    if(horsLigne()){ids=ordreCourant(d,sel);trace=[]}  // sans réseau : ordre actuel, itinéraire calculé au retour du réseau
    else if(d.cle!==cle||!trace.length){if(d.manuel)trace=await tracerOrdre(ids,d.dech,d.cam);else{const r=await calculerTournee(sel,d.dech,d.cam);ids=r.ordre;trace=r.trace}}
    let t=d.id&&T(d.id);const neu=!t;if(neu)t={id:uid(),st:{},i:0};
    const n={...t,imp:null,nom:"",type:d.type||"",depart:d.depart||"",gain:gainOrdre(sel,ids,d.dech),cam:d.cam,date:d.date,ch:d.ch,eq:d.eq,dech:d.dech,ids,trace,envoyee:el.dataset.s==="1"||!!t.envoyee};
    if(n.envoyee)n.prog="";if(!n.date){n.envoyee=false;n.prog=""}
    n.st={...n.st};Object.keys(n.st).forEach(k=>{if(!seq(n).includes(k))delete n.st[k]});n.i=Math.max(0,Math.min(n.i||0,seq(n).length-1));
    await sauver("tournees",n);if(neu)TOURS.push(n);else Object.assign(t,n);S.view=S.back||"tournees";S.td=null;
    Suivi.evenement(n.envoyee?"tournee_envoyee":"tournee_enregistree",{arrets:ids.length,nouvelle:neu,dechetterie:!!n.dech,routier:(trace||[]).some(l=>l.route)});
    toast(n.envoyee?`Tournée envoyée à ${CHn(n.ch)}`:"Tournée enregistrée")});scrollTo({top:0});break}
  case "delTour":{const id=S.td.id;if(!deuxFois("tour",S.td.estModele?"Touchez encore « Supprimer » pour effacer la tournée type (les tournées déjà lancées restent).":"Touchez encore « Supprimer » pour effacer la tournée."))return;
   await enr(async()=>{await supprimer("tournees",id);TOURS=TOURS.filter(t=>t.id!==id);MODELES=MODELES.filter(t=>t.id!==id);S.view=S.back||"tournees";S.td=null},"Tournée supprimée");break}
  case "dupTour":readTd();S.td={...S.td,id:null,nom:"",sel:new Set(S.td.sel),ord:[...(S.td.ord||[])]};render();toast("Copie prête, à enregistrer");break;
  case "newCam":if(CAM.length>=limiteCamions()){toast(`L'abonnement compte ${limiteCamions()} camions au maximum.`,5000);return}S.form={id:uid(),nom:"",desc:"",immat:""};S.panel="cam";S.confirm=false;render();break;
  case "saveCam":{const c=S.form;["nom","desc","immat"].forEach(k=>c[k]=$("#k-"+k).value.trim());if(!c.nom){toast("Indiquez un nom.");return}
   const nk=k=>{const x=parseFloat(String($("#k-"+k).value).replace(",","."));return Number.isFinite(x)&&x>0?x:GABARIT[k]};
   c.veh={nom:c.nom,type:$("#k-type").value,hauteur:nk("hauteur"),largeur:nk("largeur"),longueur:nk("longueur"),poids:nk("poids")};
   await enr(async()=>{await sauver("camions",c);const ex=CAM.find(x=>x.id===c.id);if(ex)Object.assign(ex,c);else CAM.push({...c});S.panel=null},"Camion enregistré");break}
  case "yesDelCam":{const id=S.form.id;await enr(async()=>{await supprimer("camions",id);CAM=CAM.filter(c=>c.id!==id);TOURS.forEach(t=>{if(t.cam===id)t.cam=""});S.panel=null;S.confirm=false},"Camion retiré");break}
  case "newEq":S.form={id:uid(),nom:"",tel:""};S.panel="eq";S.confirm=false;render();break;
  case "saveEq":{const c=S.form;c.nom=$("#e-nom").value.trim();c.tel=$("#e-tel").value.trim();if(!c.nom){toast("Indiquez un nom.");return}
   await enr(async()=>{await sauver("equipiers",c);const ex=EQ.find(x=>x.id===c.id);if(ex)Object.assign(ex,c);else EQ.push({...c});S.panel=null},"Équipier enregistré");break}
  case "yesDelEq":{const id=S.form.id;await enr(async()=>{await supprimer("equipiers",id);EQ=EQ.filter(c=>c.id!==id);TOURS.forEach(t=>t.eq=(t.eq||[]).filter(x=>x!==id));S.panel=null;S.confirm=false},"Équipier retiré");break}
  case "unplan":readTd();S.td.date="";render();break;
  case "planOn":{const t=T(el.dataset.id);await enr(async()=>{await sauver("tournees",{...t,date:S.pday});t.date=S.pday},`« ${tName(t)} » planifiée le ${fdate(S.pday)}`);break}
  case "pday":{S.pday=el.dataset.d;const w=monday(S.pday);if(S.pday<S.pstart||S.pday>addDays(S.pstart,6))S.pstart=w;S.cal=null;render();break}
  case "tfilt":S.tfo=!S.tfo;render();break;
  case "tstat":S.tst=S.tst===el.dataset.v?"":el.dataset.v;render();break;
  case "ftf":S.tf=S.tf===el.dataset.v?"":el.dataset.v;render();break;
  case "fclear":S.ville=S.tf=S.fty="";render();break;
  case "tclear":S.tch=S.tcam=S.tst="";render();break;
  case "pwk":S.pstart=addDays(S.pstart,+el.dataset.n);render();break;
  case "cal":S.cal=S.cal?null:S.pday.slice(0,7);render();break;
  case "calm":{const x=new Date(S.cal+"-15T12:00:00");x.setMonth(x.getMonth()+(+el.dataset.n));S.cal=dateLocale(x).slice(0,7);render();break}
  case "pmode":S.pmode=el.dataset.m;render();break;
  case "launchDay":{const ts=dayTours(S.pday).filter(t=>!partie(t)&&t.ch&&t.cam);if(!ts.length){toast("Choisissez d'abord un camion et un chauffeur.");return}const now=S.pmode==="now";
   await enr(async()=>{const ns=ts.map(t=>now?{...t,envoyee:true,prog:""}:{...t,prog:S.pmode});await sauverPlusieurs("tournees",ns);ns.forEach((n,i)=>Object.assign(ts[i],n))},
    now?`${ts.length} tournée${ts.length>1?"s":""} envoyée${ts.length>1?"s":""} aux chauffeurs`:`${ts.length} tournée${ts.length>1?"s":""} programmée${ts.length>1?"s":""} : ${PROG[S.pmode].toLowerCase()}`);break}
  case "unprog":{const ts=dayTours(S.pday).filter(t=>!t.envoyee&&t.prog);await enr(async()=>{await sauverPlusieurs("tournees",ts.map(t=>({...t,prog:""})));ts.forEach(t=>t.prog="")},"Programmation annulée, retour en brouillon");break}
  case "newTourDay":go(()=>openTourEditor(null));break;
  case "newCh":if(CH.length>=limiteChauffeurs()){toast(`L'abonnement compte ${limiteChauffeurs()} chauffeurs au maximum.`,5000);return}S.form={id:uid(),nom:"",tel:"",code:String(1000+Math.floor(Math.random()*9000))};S.panel="chauffeur";S.confirm=false;render();break;
  case "genCode":$("#c-code").value=String(1000+Math.floor(Math.random()*9000));break;
  case "saveCh":{const c=S.form;c.nom=$("#c-nom").value.trim();c.tel=$("#c-tel").value.trim();c.code=$("#c-code").value.trim();if(!c.nom){toast("Indiquez un nom.");return}if(!/^\d{4}$/.test(c.code)){toast("Le code doit faire 4 chiffres.");return}
   await enr(async()=>{await sauver("chauffeurs",c);const ex=CH.find(x=>x.id===c.id);if(ex)Object.assign(ex,c);else CH.push({...c});S.panel=null},"Chauffeur enregistré");break}
  case "mvStop":{const d=S.td,o=ordreCourant(d,[...d.sel]),i=+el.dataset.i,j=i+(+el.dataset.n);if(j<0||j>=o.length)return;
   [o[i],o[j]]=[o[j],o[i]];d.ord=o;d.manuel=true;recalculer();const y=scrollY;render();scrollTo({top:y});break}
  case "autoOrd":S.td.manuel=false;recalculer();render();toast("Calcul du meilleur ordre…");break;
  case "useProp":readTd();S.td.dech=proposeDech([...S.td.sel],S.td.date);S.td.dechAuto=true;recalculer();render();break;
  case "horCopie":{const v=[0,1,2,3].map(k=>$(`#h-0-${k}`).value);[1,2,3,4].forEach(i=>v.forEach((x,k)=>$(`#h-${i}-${k}`).value=x));toast("Horaires du lundi copiés du mardi au vendredi");break}
  case "newDech":S.form={id:uid(),nom:"",adr:"",cp:"",ville:"",tel:"",horaires:"",infos:"",lat:null,lon:null};S.panel="dech";S.confirm=false;render();break;
  case "saveDech":{const d=S.form;["nom","adr","cp","ville","tel","infos"].forEach(k=>d[k]=$("#d-"+k).value.trim());d.horaires=lireEditeurHoraires(d.horaires);
   if(!d.nom||!(d.adr||d.ville)){toast("Il faut un nom et une adresse.");return}
   const ex=D(d.id),la=parseFloat($("#d-lat").value),lo=parseFloat($("#d-lon").value);const base=ex||d._base;delete d._base;let moved=!base||!aPos(d)||base.adr!==d.adr||base.cp!==d.cp||base.ville!==d.ville;
   if(Number.isFinite(la)&&Number.isFinite(lo)){d.lat=la;d.lon=lo;moved=false}
   await enr(async()=>{if(moved)await placerFiche(d,true);await sauver("dechetteries",d);if(ex)Object.assign(ex,d);else DECH.push({...d});
    const sans=F.filter(f=>!f.dech&&aPos(f));sans.forEach(f=>f.dech=nearestDech(f));await sauverPlusieurs("fiches",sans);S.panel=null;
    toast(aPos(d)?"Déchetterie enregistrée":"Déchetterie enregistrée, adresse introuvable",3500)});break}
  case "yesDelDech":{const id=S.form.id;await enr(async()=>{await supprimer("dechetteries",id);DECH=DECH.filter(d=>d.id!==id);const ch=F.filter(f=>f.dech===id);ch.forEach(f=>f.dech=nearestDech(f));await sauverPlusieurs("fiches",ch);TOURS.forEach(t=>{if(t.dech===id)t.dech=""});S.panel=null;S.confirm=false},"Déchetterie supprimée");break}
  case "yesDelCh":{const id=S.form.id;await enr(async()=>{await supprimer("chauffeurs",id);CH=CH.filter(c=>c.id!==id);TOURS.forEach(t=>{if(t.ch===id)t.ch=""});S.panel=null;S.confirm=false},"Chauffeur supprimé");break}
  case "impBack":go(()=>{S.imp=null;S.view="fiches"});break;
  case "impXls":{const {tab,corresp}=S.imp,rows=lignesVersFiches(tab,corresp),idx=parTel();let n=0,u=0;const out=[];
   rows.forEach(o=>{const d=idx.get(cleTel(o.tel));if(d){const m={...d};Object.keys(o).forEach(k=>{if(o[k])m[k]=o[k]});if(m.adr!==d.adr||m.cp!==d.cp||m.ville!==d.ville){m.lat=null;m.lon=null}out.push(m);u++}
    else{const f={...blank(),...o};out.push(f);if(cleTel(f.tel).length>=9)idx.set(cleTel(f.tel),f);n++}});
   const ok=await enr(async()=>{await sauverPlusieurs("fiches",out);out.forEach(o=>{const ex=G(o.id);if(ex)Object.assign(ex,o);else F.unshift(o)})},`${n} fiche${n>1?"s":""} ajoutée${n>1?"s":""}, ${u} mise${u>1?"s":""} à jour`);
   if(ok){Suivi.evenement("import_excel",{nouvelles:n,mises_a_jour:u});go(()=>{S.view="fiches";S.imp=null;S.sort={k:"cree",d:-1}});placerEnFond(out.map(o=>o.id))}break}
 }
});
document.addEventListener("input",e=>{
 const id=e.target.id;
 if(id==="q")keepFocus(id,()=>S.q=e.target.value);
 if(id==="tq")keepFocus(id,()=>S.tq=e.target.value);
 if(id==="cq")keepFocus(id,()=>S.cq=e.target.value);
 if(id==="tpq")keepFocus(id,()=>{readTd();S.tpq=e.target.value});
});
document.addEventListener("click",e=>{if(S.tfo&&!e.target.closest(".fwrap")){S.tfo=false;render()}if(S.cal&&!e.target.closest(".phead")){S.cal=null;render()}},true);
(()=>{let acc=0,sx=null,lock=0;const shift=n=>{if(Date.now()<lock)return;lock=Date.now()+350;S.pstart=addDays(S.pstart,n);render()};
 document.addEventListener("wheel",e=>{if(!e.target.closest(".days"))return;if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();acc+=e.deltaX;if(Math.abs(acc)>60){shift(acc>0?7:-7);acc=0}},{passive:false});
 document.addEventListener("pointerdown",e=>{sx=e.target.closest(".days")?e.clientX:null});
 document.addEventListener("pointerup",e=>{if(sx==null)return;const dx=e.clientX-sx;sx=null;if(Math.abs(dx)>50){shift(dx<0?7:-7);const k=ev=>{ev.stopPropagation();ev.preventDefault()};document.addEventListener("click",k,{capture:true,once:true});setTimeout(()=>document.removeEventListener("click",k,true),50)}});
})();
document.addEventListener("change",async e=>{
 const id=e.target.id,v=e.target.value;
 if(id==="ville"){S.ville=v;render()}
 if(id==="tf"){S.tf=v;render()}
 if(id==="fty"){S.fty=v;render()}
 if(id==="td-type"||id==="td-depart"){readTd();render()}
 if(id==="p-type_id"&&S.panel==="fiche"){readPanel();render()}
 if(id==="tch"){S.tch=v;render()}
 if(id==="tst"){S.tst=v;render()}
 if(id==="tcam"){S.tcam=v;render()}
 if(id==="td-cam"||id==="td-ch"||id==="td-eq0"||id==="td-eq1"||id==="td-date"){readTd();render()}
 if(id==="td-dech"){readTd();S.td.dechAuto=false;recalculer();render()}
 if(id==="td-cam"){readTd();recalculer();render()}
 // Le jour change : si la déchetterie est choisie automatiquement, en reprendre une ouverte ce jour-là.
 if(id==="td-date"&&S.td&&S.td.dechAuto&&S.td.sel.size){const p=proposeDech([...S.td.sel],S.td.date);if(p!==S.td.dech){S.td.dech=p;recalculer();render()}}
 if(e.target.dataset.col!=null&&S.imp){S.imp.corresp[+e.target.dataset.col]=v;render()}
 if(id==="bulkTour"&&v){if(lectureSeule()){e.target.value="";return}if(v==="new"){const s=new Set(S.sel);go(()=>{openTourEditor(null);S.td.sel=s;if(S.td.dechAuto)S.td.dech=proposeDech([...s],S.td.date)});S.sel.clear();recalculer()}
  else{const t=T(v),n=S.sel.size,ids=[...new Set([...t.ids,...S.sel])];S.sel.clear();
   await enr(async()=>{const r=await calculerTournee(ids,t.dech,t.cam);const nt={...t,ids:r.ordre,trace:r.trace};await sauver("tournees",nt);Object.assign(t,nt)},`${n} fiche${n>1?"s":""} ajoutée${n>1?"s":""} à « ${tName(t)} »`)}}
 const p=e.target.closest("[data-pick]");if(p){readTd();p.checked?S.td.sel.add(p.dataset.pick):S.td.sel.delete(p.dataset.pick);if(S.td.dechAuto)S.td.dech=proposeDech([...S.td.sel],S.td.date);recalculer();const y=scrollY;render();scrollTo({top:y})}
 if(id==="phIn"&&e.target.files.length){if(lectureSeule())return;const fs=[...e.target.files];e.target.value="";lireFichiers(fs)}
 if(id==="phTour"&&e.target.files.length){if(lectureSeule())return;const fs=[...e.target.files];e.target.value="";if(S.view!=="tedit")openTourEditor(null);envoyerPourTour(fs)}
 if(id==="xlIn"&&e.target.files.length){if(lectureSeule())return;const f=e.target.files[0];e.target.value="";
  try{const tab=await lireTableau(f);if(!tab.corps.length){toast("Ce fichier ne contient aucune ligne.");return}go(()=>{S.view="import";S.imp={tab,corresp:tab.tete.map(colonneDevinee)}})}catch(err){toast("Fichier illisible : "+err.message,4500)}}
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&S.panel){S.panel=null;render()}});
document.addEventListener("visibilitychange",async()=>{if(document.visibilityState!=="visible"||!COMPTE||S.panel||S.view==="tedit"||S.busy)return;TODAY=dateLocale();await recharger();render()});
// Rafraîchit le planning et la liste des tournées ; toutes les 5 s quand une tournée est en cours d'import sur un autre appareil.
let tic=0;setInterval(async()=>{tic++;if(document.visibilityState!=="visible"||!COMPTE||S.panel||S.busy||S.charge||(typeof LECTURE!=="undefined"&&LECTURE))return;
 const vue=S.view==="planning"||S.view==="tournees",suivi=TOURS.some(importEnCours)&&(vue||(S.view==="tedit"&&S.td&&importEnCours(T(S.td.id))));
 if(!(suivi||(vue&&tic%6===0)))return;
 if(S.view==="tedit"){const t=T(S.td.id);await recharger();const n=T(S.td.id);if(n&&t&&n.ids.join()!==t.ids.join()){n.ids.forEach(i=>S.td.sel.add(i));recalculer()}}else await recharger();render()},5000);
