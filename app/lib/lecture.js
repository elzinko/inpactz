/* Lecture des fiches : PDF (pdf.js), photos (Tesseract, OCR sur l'appareil), Excel/CSV (SheetJS).
   Tout tourne dans le navigateur, sans clé API. */
const _scripts={};
function chargerScript(src){return _scripts[src]||(_scripts[src]=new Promise((ok,ko)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>{delete _scripts[src];ko(new Error("chargement impossible ("+src+")"))};document.head.appendChild(s)}))}
let ocrWorker = null;
let ocrAvance = null; // reçoit l'avancement de la reconnaissance (0 à 1) de l'image en cours
async function ocr(image, progression) { return (await ocrDetail(image, progression)).texte; }
/** Texte lu + confiance moyenne de Tesseract (0-100). Une photo à l'envers ou de travers donne une confiance basse. */
async function ocrDetail(image, progression = () => {}, avance = null) {
  ocrAvance = avance;
  if (!ocrWorker) {
    progression("préparation de l'OCR");
    await chargerScript("/vendor/tesseract/tesseract.min.js");
    ocrWorker = await Tesseract.createWorker("fra", 1, {
      workerPath: new URL("/vendor/tesseract/worker.min.js", location.href).href,
      corePath: new URL("/vendor/tesseract/core/", location.href).href,
      langPath: new URL("/vendor/tesseract/lang/", location.href).href,
      gzip: false,
      cacheMethod: "none",
      logger: (m) => { if (ocrAvance && m && m.status === "recognizing text" && typeof m.progress === "number") ocrAvance(m.progress); },
    });
    await ocrWorker.setParameters({ tessedit_pageseg_mode: "4", preserve_interword_spaces: "1" });
  }
  const r = await ocrWorker.recognize(image);
  return { texte: r.data.text, conf: r.data.confidence || 0 };
}

/** Texte d'un PDF en gardant les colonnes : les blocs éloignés sont séparés par plusieurs espaces. */
async function textePdf(buf, progression) {
  await chargerScript("/vendor/pdfjs/pdf.min.js");
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("/vendor/pdfjs/pdf.worker.min.js", location.href).href;
  const doc = await pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 40); i++) {
    progression(`page ${i}/${doc.numPages}`);
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const items = tc.items.filter((it) => it.str !== undefined);
    if (items.map((x) => x.str).join("").replace(/\W/g, "").length < 20) {
      // Page scannée : on la rend en image et on fait l'OCR.
      const vp = page.getViewport({ scale: 2.5 });
      const cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
      const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: cx, viewport: vp }).promise;
      progression(`OCR page ${i}`);
      pages.push(await ocr(cv, progression));
      continue;
    }
    // Regroupe par ligne (même y), puis trie par x.
    const lignes = new Map();
    for (const it of items) {
      const y = Math.round(it.transform[5] / 3);
      if (!lignes.has(y)) lignes.set(y, []);
      lignes.get(y).push(it);
    }
    const ys = [...lignes.keys()].sort((a, b) => b - a);
    const out = [];
    for (const y of ys) {
      const its = lignes.get(y).sort((a, b) => a.transform[4] - b.transform[4]);
      let l = "", fin = null;
      for (const it of its) {
        const x = it.transform[4];
        const h = Math.abs(it.transform[3]) || 10;
        if (fin !== null) {
          const ecart = x - fin;
          l += ecart > h * 1.2 ? "   " : ecart > h * 0.15 ? " " : "";
        }
        l += it.str;
        fin = x + (it.width || 0);
      }
      out.push(l);
    }
    pages.push(out.join("\n"));
  }
  return { texte: pages.join("\n"), pages, methode: "pdf" };
}

/** Image prête pour l'OCR : réduite à 2600 px, pivotée de `rot` degrés, en niveaux de gris contrastés. */
async function imagePourOcr(f, rot = 0) {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("image illisible")); i.src = url; });
    const max = 2600, sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * sc), h = Math.round(img.naturalHeight * sc);
    const rendre = (deg) => {
      const a = (deg * Math.PI) / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
      const cv = document.createElement("canvas"); cv.width = Math.round(w * c + h * sn); cv.height = Math.round(w * sn + h * c);
      const cx = cv.getContext("2d", { willReadFrequently: true }); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
      cx.translate(cv.width / 2, cv.height / 2); cx.rotate(a); cx.drawImage(img, -w / 2, -h / 2, w, h);
      contraste(cx, cv.width, cv.height);
      return cv;
    };
    const cv = rendre(rot);
    // Redresse une photo légèrement penchée (jusqu'à ±8°).
    const penche = inclinaison(cv);
    return Math.abs(penche) >= 0.5 ? rendre(rot - penche) : cv;
  } finally { URL.revokeObjectURL(url); }
}
/** Estime l'inclinaison des lignes de texte (en degrés) : l'angle qui rend les lignes les plus nettes
    quand on additionne les pixels sombres ligne par ligne (méthode des profils de projection). */
function inclinaison(src) {
  const W = 500, k = W / src.width, H = Math.max(1, Math.round(src.height * k));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const cx = c.getContext("2d", { willReadFrequently: true }); cx.drawImage(src, 0, 0, W, H);
  const px = cx.getImageData(0, 0, W, H).data, xs = [], ys = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4] < 110) { xs.push(x - W / 2); ys.push(y); }
  if (xs.length < 200) return 0;
  const note = (deg) => {
    const t = Math.tan((deg * Math.PI) / 180), off = W, bins = new Float64Array(H + 2 * off);
    for (let i = 0; i < xs.length; i++) bins[Math.round(ys[i] - xs[i] * t) + off]++;
    let s = 0; for (let i = 1; i < bins.length; i++) { const d = bins[i] - bins[i - 1]; s += d * d; }
    return s;
  };
  let best = 0, bestNote = note(0);
  for (let d = -8; d <= 8; d += 0.5) { if (!d) continue; const n = note(d); if (n > bestNote * 1.02) { bestNote = n; best = d; } }
  // Affinage autour du meilleur angle.
  for (let d = best - 0.4; d <= best + 0.4; d += 0.2) { const n = note(d); if (n > bestNote) { bestNote = n; best = d; } }
  return Math.round(best * 10) / 10;
}
/** Niveaux de gris + étirement des niveaux (photo sombre ou délavée). */
function contraste(cx, w, h) {
  const d = cx.getImageData(0, 0, w, h), px = d.data, hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) { const g = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000 | 0; px[i] = g; hist[g]++; }
  const n = px.length / 4; let lo = 0, hi = 255, c = 0;
  while (lo < 255 && (c += hist[lo]) < n * 0.01) lo++;
  c = 0; while (hi > 0 && (c += hist[hi]) < n * 0.01) hi--;
  const k = hi > lo + 20 ? 255 / (hi - lo) : 1, b = hi > lo + 20 ? lo : 0;
  for (let i = 0; i < px.length; i += 4) { const v = Math.max(0, Math.min(255, (px[i] - b) * k)); px[i] = px[i + 1] = px[i + 2] = v; }
  cx.putImageData(d, 0, 0);
}


/* ---------- texte d'une fiche → champs (nom, prénom, téléphone, e-mail, adresse) ---------- */
const RE_TEL=/(?:\+33\s?|0)[1-9](?:[\s.\-]?\d{2}){4}/;
const RE_MAIL=/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/;
const RE_CPVILLE=/\b(\d{5})\s+([A-Za-zÀ-ÿ'’\- ]{2,60})/;
const RE_VOIE=/\b(\d{1,4}\s?(?:bis|ter|[a-c])?\s*,?\s+(?:rue|avenue|av\.?|bd|boulevard|place|pl\.?|chemin|ch\.?|impasse|imp\.?|allée|allee|route|rte|quai|cours|square|sq\.?|résidence|residence|lotissement|lot\.?|hameau|sentier|voie|passage|rond-point|faubourg|fg|promenade|parvis|cité|cite|clos|domaine|mail)\b[^\n,;]*)/i;
const RE_VOIE_SEULE=/\b((?:rue|avenue|boulevard|place|chemin|impasse|allée|route|quai|lieu-dit|lieudit|hameau)\s+[^\n,;\d]{3,})/i;
const normTel=t=>{let d=String(t||"").replace(/\D/g,"");if(d.startsWith("33")&&d.length===11)d="0"+d.slice(2);return d.length===10?d.replace(/(\d{2})(?=\d)/g,"$1 "):String(t||"").trim()};
const cleTel=t=>String(t||"").replace(/\D/g,"").replace(/^33(?=\d{9}$)/,"0");
const propre=s=>String(s||"").replace(/\s+/g," ").replace(/^[\s:\-–,.]+|[\s:\-–,.]+$/g,"");
const titre=s=>propre(s).toLowerCase().replace(/(^|[\s\-'’])([a-zà-ÿ])/g,(m,a,b)=>a+b.toUpperCase()).replace(/-(Sur|Sous|En|Le|La|Les|De|Du|Des|Et|Aux|Lès|Lez)(?=-)/g,m=>m.toLowerCase());
function apresEtiquette(lignes,re){for(const l of lignes){const m=l.match(re);if(m){const v=propre(l.slice(m.index+m[0].length));if(v)return v}}return""}
function ficheDepuisTexte(texte){
 const brut=String(texte||"").replace(/\r/g,"");const lignes=brut.split("\n").map(l=>l.trim()).filter(Boolean);
 const f={nom:"",prenom:"",tel:"",email:"",adr:"",cp:"",ville:"",infos:""};
 const mt=brut.match(RE_TEL);if(mt)f.tel=normTel(mt[0]);
 const mm=brut.match(RE_MAIL);if(mm)f.email=mm[0].toLowerCase();
 const mc=brut.match(RE_CPVILLE);if(mc){f.cp=mc[1];f.ville=titre(mc[2].split(/\s{2,}|\s+(?:t[ée]l|tel\.?|portable|mail|e-mail)\b/i)[0])}
 const mv=brut.match(RE_VOIE)||brut.match(RE_VOIE_SEULE);if(mv)f.adr=propre(mv[1].replace(RE_CPVILLE,"").replace(RE_TEL,""));
 // Nom et prénom : étiquettes (« Nom : », « Prénom : ») sinon civilité (M., Mme), sinon première ligne en capitales.
 let nom=apresEtiquette(lignes,/\bnom(?:\s+de\s+famille)?\s*[:\-]\s*/i),prenom=apresEtiquette(lignes,/\bpr[ée]nom\s*[:\-]\s*/i);
 if(nom&&/pr[ée]nom/i.test(nom))nom=propre(nom.split(/pr[ée]nom\s*[:\-]?/i)[0]);
 if(!nom){const civ=brut.match(/\b(?:M\.|Mr|Monsieur|Mme|Madame|Mlle|Mademoiselle)\s+([A-Za-zÀ-ÿ'’\-]+)(?:\s+([A-Za-zÀ-ÿ'’\-]+))?/);
  if(civ){const a=civ[1],b=civ[2]||"";if(b&&b===b.toUpperCase()&&a!==a.toUpperCase()){prenom=prenom||a;nom=b}else{nom=a;prenom=prenom||b}}}
 if(!nom){const l=lignes.find(x=>/^[A-ZÀ-Ý'’\-]{2,}(?:\s+[A-Za-zÀ-ÿ'’\-]+){0,2}$/.test(x)&&!RE_VOIE.test(x)&&!/\b(FICHE|CLIENT|ROTATION|BAC|PAV|COLLECTE|TOURN[ÉE]E)\b/.test(x));
  if(l){const p=l.split(/\s+/);nom=p[0];prenom=prenom||p.slice(1).join(" ")}}
 f.nom=propre(nom).toUpperCase()===propre(nom)?titre(nom):propre(nom);f.prenom=titre(prenom);
 // Fiches à étiquettes (« Adresse : », « Code postal : », « Ville : ») : elles priment sur la détection libre.
 const eAdr=apresEtiquette(lignes,/\badresse\s*[:\-]\s*/i),eCp=apresEtiquette(lignes,/\bcode\s+postal\s*[:\-]\s*/i),eVille=apresEtiquette(lignes,/^(?:ville|commune)\s*[:\-]\s*/i);
 if(eAdr&&/\d|rue|chemin|route|avenue|place|all[ée]e|impasse/i.test(eAdr))f.adr=propre(eAdr.replace(RE_CPVILLE,""));
 const cp5=/\b\d{5}\b/.exec(eCp);if(cp5)f.cp=cp5[0];if(eVille&&/[a-z]/i.test(eVille))f.ville=titre(eVille);
 const inf=apresEtiquette(lignes,/\b(?:infos?|informations?|commentaires?|remarques?|observations?|acc[èe]s|digicode)\s*[:\-]\s*/i);if(inf)f.infos=inf;
 return f}

/* ---------- champs propres au type, lus sur le document ----------
   Pour chaque champ, cherche son intitulé (ou un autre intitulé donné dans l'éditeur) sur une ligne et lit ce qui suit.
   Les cases cochées ne sont pas lues (la coche manuscrite n'est pas reconnue de façon fiable). */
const minAccent=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function valeurChamp(c,v,ligne){v=propre(v);const n=minAccent(v+" "+ligne);
 switch(c.type){
  case "date":{const m=/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/.exec(v.replace(/(\d)\s+(?=\d)/g,"$1").replace(/\s*([\/.\-])\s*/g,"$1"));if(!m)return"";const a=m[3].length===2?"20"+m[3]:m[3];return`${a}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`}
  case "heure":{const m=/\b(\d{1,2})\s*[h:]\s*(\d{2})?\b/i.exec(v);return m&&+m[1]<24?`${m[1].padStart(2,"0")}:${m[2]||"00"}`:""}
  case "nombre":{const m=/-?\d+(?:[.,]\d+)?/.exec(v);return m?parseFloat(m[0].replace(",",".")):""}
  case "telephone":{const m=v.match(RE_TEL);return m?normTel(m[0]):""}
  case "email":{const m=v.match(RE_MAIL);return m?m[0].toLowerCase():""}
  case "choix":{const o=(c.options||[]).find(o=>minAccent(v).includes(minAccent(o)));return o||""}
  case "case":case "multiple":return"";
  default:return v.length<=300?v:""}}
function champsDepuisTexte(texte,champs){const out={};if(!champs||!champs.length)return out;
 const lignes=String(texte||"").replace(/\r/g,"").split("\n").map(l=>l.trim()).filter(Boolean),nl=lignes.map(minAccent);
 const etiq=c=>[c.libelle,...String(c.alias||"").split(",")].map(x=>minAccent(x).trim()).filter(x=>x.length>=2);
 const toutes=champs.flatMap(etiq);
 // Les champs remplis par le chauffeur sont souvent manuscrits : on ne les lit pas (risque de valeurs fausses).
 for(const c of champs){if(c.type==="case"||c.type==="multiple"||c.qui==="remplit")continue;
  for(const e of etiq(c)){let trouve=false;
   for(let i=0;i<lignes.length&&!trouve;i++){const k=nl[i].indexOf(e);if(k<0)continue;
    if(k>0&&/[a-z0-9]/.test(nl[i][k-1]))continue;  // « nom » dans « prénom »
    let v=lignes[i].slice(k+e.length),vn=nl[i].slice(k+e.length);
    if(/^[a-z0-9]/.test(vn))continue;
    // S'arrête à l'intitulé d'un autre champ sur la même ligne.
    const fin=Math.min(...toutes.filter(x=>x!==e).map(x=>{const j=vn.indexOf(x);return j>0?j:Infinity}));if(fin<Infinity){v=v.slice(0,fin);vn=vn.slice(0,fin)}
    v=v.replace(/^[\s:.\-–]+/,"");
    if(!v&&lignes[i+1]&&c.type!=="choix"&&!/:/.test(lignes[i+1])&&!toutes.some(x=>nl[i+1].includes(x)))v=lignes[i+1];  // valeur sous l'intitulé
    const x=valeurChamp(c,v,lignes[i]);if(x!==""&&x!=null){out[c.id]=x;trouve=true}}
   if(trouve)break}}
 return out}

/* ---------- Excel / CSV ---------- */
async function lireTableau(fichier){
 await chargerScript("/vendor/xlsx/xlsx.full.min.js");
 const buf=await fichier.arrayBuffer();let wb;
 // CSV : UTF-8 si possible (accents), sinon l'encodage Windows d'Excel.
 if(/\.csv$/i.test(fichier.name||"")||/csv/i.test(fichier.type||"")){let t;try{t=new TextDecoder("utf-8",{fatal:true}).decode(buf)}catch(e){t=new TextDecoder("windows-1252").decode(buf)}
  wb=XLSX.read(t.replace(/^\ufeff/,""),{type:"string",cellDates:false,raw:false})}
 else wb=XLSX.read(buf,{type:"array",cellDates:false,raw:false});
 const ws=wb.Sheets[wb.SheetNames[0]];const rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:"",raw:false,blankrows:false});
 // Ligne d'en-tête : la première qui contient au moins deux libellés connus.
 let h=rows.findIndex(r=>r.filter(c=>colonneDevinee(c)).length>=2);if(h<0)h=0;
 const tete=rows[h].map(c=>String(c).trim());const corps=rows.slice(h+1).filter(r=>r.some(c=>String(c).trim()));
 return{tete,corps,nom:fichier.name}}
const DEVINE=[["nom",/^(nom|nom de famille|client|nom client|name)$/i],["prenom",/^(pr[ée]nom|first ?name)$/i],["tel",/(t[ée]l|portable|mobile|phone|gsm)/i],
 ["email",/(mail|courriel)/i],["cp",/^(cp|code ?postal|c\.p\.?)$/i],["ville",/^(ville|commune|localit[ée]|city)$/i],["adr",/(adresse|rue|voie|address)/i],
 ["infos",/(commentaire|infos?|remarque|observation|acc[èe]s|consigne)/i],["notes",/^(notes?|interne)$/i]];
function colonneDevinee(c){c=String(c||"").trim();if(!c)return"";for(const [k,re] of DEVINE)if(re.test(c))return k;return""}
function lignesVersFiches(tab,corresp){
 return tab.corps.map(r=>{const o={};corresp.forEach((k,i)=>{if(!k)return;const v=String(r[i]??"").trim();if(!v)return;o[k]=o[k]?o[k]+" "+v:v});
  if(o.tel)o.tel=normTel(o.tel);if(o.email)o.email=o.email.toLowerCase();
  if(o.cp&&/^\d{4}$/.test(o.cp))o.cp="0"+o.cp;
  if(!o.cp&&o.adr){const m=o.adr.match(RE_CPVILLE);if(m){o.cp=m[1];o.ville=o.ville||titre(m[2]);o.adr=propre(o.adr.replace(m[0],""))}}
  return o}).filter(o=>o.nom||o.adr||o.tel)}

/* ---------- adresses → GPS (Base Adresse Nationale, service public sans clé) ---------- */
const GEOCODEURS=["https://data.geopf.fr/geocodage/search","https://api-adresse.data.gouv.fr/search/"];
async function geocoder(q,pres){
 let derniere="";
 for(const base of GEOCODEURS){const u=new URL(base);u.searchParams.set("q",q.slice(0,200));u.searchParams.set("limit","1");
  if(base.includes("geopf"))u.searchParams.set("index","address");
  if(pres&&aPos(pres)){u.searchParams.set("lat",(+pres.lat).toFixed(5));u.searchParams.set("lon",(+pres.lon).toFixed(5))}
  for(let essai=0;essai<3;essai++){try{const r=await fetch(u);
    if(r.status===429){await new Promise(ok=>setTimeout(ok,800*(essai+1)));continue}
    if(!r.ok){derniere="HTTP "+r.status;break}
    const j=await r.json(),x=(j.features||[])[0];if(!x)return null;
    return{lon:x.geometry.coordinates[0],lat:x.geometry.coordinates[1],label:x.properties.label||"",score:x.properties.score??0,cp:x.properties.postcode||"",ville:x.properties.city||""}}
   catch(e){derniere=e.message;break}}}
 throw new Error("Recherche d'adresse impossible ("+(derniere||"réseau")+")")}
/** Adresse la plus proche d'une position (pour une déchetterie trouvée sur la carte sans adresse). */
async function adresseInverse(p){
 const u=new URL("https://api-adresse.data.gouv.fr/reverse/");u.searchParams.set("lat",(+p.lat).toFixed(6));u.searchParams.set("lon",(+p.lon).toFixed(6));u.searchParams.set("limit","1");
 const r=await fetch(u);if(!r.ok)return null;const x=((await r.json()).features||[])[0];if(!x)return null;
 return{rue:x.properties.name||"",cp:x.properties.postcode||"",ville:x.properties.city||""}}
/* ---------- saisie aidée des adresses (même service, sans clé) ---------- */
// <input data-adr> propose des adresses en cours de frappe. data-adr="p" : le champ reçoit le n° et la rue,
// #p-cp et #p-ville le code postal et la commune. data-lat / data-lon : id des champs qui reçoivent la position.
async function suggererAdresses(q){
 for(const base of GEOCODEURS){const u=new URL(base);u.searchParams.set("q",q.slice(0,200));u.searchParams.set("limit","5");u.searchParams.set("autocomplete","1");
  if(base.includes("geopf"))u.searchParams.set("index","address");
  if(typeof DEPOT!=="undefined"&&DEPOT&&aPos(DEPOT)){u.searchParams.set("lat",(+DEPOT.lat).toFixed(5));u.searchParams.set("lon",(+DEPOT.lon).toFixed(5))}
  try{const r=await fetch(u);if(!r.ok)continue;const j=await r.json();
   return(j.features||[]).map(x=>({label:x.properties.label||"",rue:x.properties.name||"",cp:x.properties.postcode||"",ville:x.properties.city||"",lat:x.geometry.coordinates[1],lon:x.geometry.coordinates[0]}))}catch(e){}}
 return[]}
/** Recherche d'un lieu par son nom ou son adresse (Photon, données OpenStreetMap, sans clé). */
async function chercherLieux(q){
 const u=new URL("https://photon.komoot.io/api/");u.searchParams.set("q",q.slice(0,200));u.searchParams.set("limit","6");u.searchParams.set("lang","fr");
 if(typeof DEPOT!=="undefined"&&DEPOT&&aPos(DEPOT)){u.searchParams.set("lat",(+DEPOT.lat).toFixed(4));u.searchParams.set("lon",(+DEPOT.lon).toFixed(4))}
 try{const r=await fetch(u);if(!r.ok)return[];const j=await r.json();
  return(j.features||[]).map(x=>{const p=x.properties||{},rue=[p.housenumber,p.street].filter(Boolean).join(" ");
   return{nom:p.name||"",rue:rue||(p.type==="street"?p.name||"":""),cp:p.postcode||"",ville:p.city||p.locality||p.district||"",lat:x.geometry.coordinates[1],lon:x.geometry.coordinates[0],
    label:[p.name,rue,[p.postcode,p.city].filter(Boolean).join(" ")].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(", ")}}).filter(x=>x.label)}catch(e){return[]}}
if(typeof document!=="undefined")(()=>{let box=null,cible=null,liste=[],minuteur=0,n=0,actif=-1;
 const h=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
 const fermer=()=>{if(box)box.remove();box=null;liste=[];actif=-1};
 const montrer=()=>{if(!box){box=document.createElement("ul");box.className="adr-sug";box.setAttribute("role","listbox");document.body.appendChild(box)}
  const r=cible.getBoundingClientRect();Object.assign(box.style,{left:r.left+"px",top:r.bottom+2+"px",width:r.width+"px"});
  box.innerHTML=liste.map((s,i)=>`<li role="option" data-i="${i}"${i===actif?' aria-selected="true"':""}>${h(s.label)}</li>`).join("")};
 const choisir=s=>{const p=cible.dataset.adr,set=(id,v)=>{const e=id&&document.getElementById(id);if(e)e.value=v};
  const l=cible.dataset.lieu;
  if(l!==undefined){cible.value=s.label;if(s.nom)set(l+"-nom",s.nom);set(l+"-adr",s.rue);set(l+"-cp",s.cp);set(l+"-ville",s.ville);set(l+"-lat",s.lat);set(l+"-lon",s.lon)}
  else if(p){cible.value=s.rue;set(p+"-cp",s.cp);set(p+"-ville",s.ville)}else cible.value=s.label;
  set(cible.dataset.lat,s.lat);set(cible.dataset.lon,s.lon);fermer()};
 document.addEventListener("input",e=>{const el=e.target;if(!(el instanceof HTMLInputElement)||!(el.hasAttribute("data-adr")||el.hasAttribute("data-lieu")))return;cible=el;clearTimeout(minuteur);
  const q=el.value.trim();if(q.length<4){fermer();return}
  minuteur=setTimeout(async()=>{const k=++n,l=await(el.hasAttribute("data-lieu")?chercherLieux(q):suggererAdresses(q));if(k!==n||cible!==el||document.activeElement!==el)return;liste=l;actif=-1;l.length?montrer():fermer()},250)});
 document.addEventListener("keydown",e=>{if(!box||e.target!==cible)return;
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();actif=(actif+(e.key==="ArrowDown"?1:liste.length-1))%liste.length;montrer()}
  else if(e.key==="Enter"&&actif>=0){e.preventDefault();choisir(liste[actif])}else if(e.key==="Escape"){e.stopPropagation();fermer()}},true);
 document.addEventListener("mousedown",e=>{const li=e.target.closest&&e.target.closest(".adr-sug li");if(li){e.preventDefault();choisir(liste[+li.dataset.i]);return}if(box&&e.target!==cible)fermer()});
 addEventListener("scroll",()=>{if(box&&cible&&document.body.contains(cible))montrer();else fermer()},true);
})();
const requeteAdresse=p=>[p.adr,[p.cp,p.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");

if(typeof module!=="undefined")module.exports={ficheDepuisTexte,champsDepuisTexte,colonneDevinee,lignesVersFiches,normTel,cleTel};
