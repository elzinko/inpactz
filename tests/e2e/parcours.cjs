// Parcours complet dans Chromium, base simulée (fake-supabase.js) :
//   node tests/e2e/parcours.cjs   (sert app/ sur le port 8765, captures dans $SORTIE)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const RACINE = path.join(__dirname, "../../app"), SORTIE = process.env.SORTIE || "/tmp/claude-0/shots";
const XLSX = require(process.env.XLSX_JS || path.join(RACINE, "vendor/xlsx/xlsx.full.min.js"));
fs.mkdirSync(SORTIE, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png" };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  const f = path.join(RACINE, p); if (!f.startsWith(RACINE) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
}).listen(8765);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const COORDS = { champagne: [48.3985, 2.7975], "mammès": [48.3846, 2.8152], moret: [48.3725, 2.817], montereau: [48.385, 2.95], paroisse: [48.387, 2.902], sablons: [48.372, 2.938], fontainebleau: [48.41, 2.70] };
const erreurs = [];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  await ctx.route("**/vendor/supabase/supabase.js", (r) => r.fulfill({ path: path.join(__dirname, "fake-supabase.js"), contentType: "text/javascript" }));
  await ctx.route("**/lib/config.js", (r) => r.fulfill({ body: fs.readFileSync(path.join(RACINE, "lib/config.js"), "utf8").replace(/supabaseUrl:"[^"]*"/, 'supabaseUrl:"https://faux.supabase.co"'), contentType: "text/javascript" }));
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ body: PNG, contentType: "image/png" }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(/geopf\.fr|api-adresse/, (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.includes("reverse")) return r.fulfill({ body: JSON.stringify({ features: [{ geometry: { coordinates: [+u.searchParams.get("lon"), +u.searchParams.get("lat")] }, properties: { name: "Route de la Plaine", postcode: "77130", city: "Montereau-Fault-Yonne", label: "Route de la Plaine 77130 Montereau-Fault-Yonne" } }] }), contentType: "application/json" });
    const q = u.searchParams.get("q").toLowerCase();
    const k = Object.keys(COORDS).find((x) => q.includes(x));
    const feats = k ? [{ geometry: { coordinates: [COORDS[k][1], COORDS[k][0]] }, properties: { label: q, score: 0.9 } }] : [];
    r.fulfill({ body: JSON.stringify({ features: feats }), contentType: "application/json" });
  });
  // PostHog : aucun envoi réel ; on compte les requêtes.
  let envoisPosthog = 0;
  // Déchetteries OpenStreetMap (Overpass) autour du dépôt.
  await ctx.route(/overpass/, (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ elements: [
    { type: "node", id: 1, lat: 48.38, lon: 2.93, tags: { amenity: "recycling", recycling_type: "centre", name: "Déchetterie de Montereau", "addr:city": "Montereau-Fault-Yonne", opening_hours: "Mo-Sa 09:00-12:00" } },
    { type: "way", id: 2, center: { lat: 48.41, lon: 2.71 }, tags: { amenity: "recycling", recycling_type: "centre" } }] }) }));
  // Recherche d'un lieu par son nom (Photon).
  await ctx.route(/photon\.komoot\.io/, (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ features: [
    { geometry: { coordinates: [2.817, 48.3725] }, properties: { name: "Déchetterie de Moret-Veneux", street: "Route de Sens", postcode: "77250", city: "Moret-Loing-et-Orvanne", osm_key: "amenity", osm_value: "recycling" } }] }) }));
  await ctx.route(/posthog\.com/, (r) => { envoisPosthog++; r.fulfill({ body: "{}", contentType: "application/json" }); });
  // Parcours principal : cookies refusés (le bandeau est testé à part, à la fin).
  await ctx.addInitScript(() => { if (location.search.includes("cookies=neuf")) return; try { localStorage.setItem("tp-consentement", JSON.stringify({ ok: false, t: Date.now() })); } catch (e) {} });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => erreurs.push("admin pageerror " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|fonts|404|ERR_FAILED/.test(m.text())) erreurs.push("admin console " + m.text()); });
  const shot = (n) => page.screenshot({ path: `${SORTIE}/${n}.png` });
  const clic = (s) => page.click(s);

  await page.goto("http://localhost:8765/admin/");
  await page.waitForSelector(".pday");
  await shot("01-planning-vide");
  // Équipe
  await clic('.side [data-nav="chauffeurs"]');
  await clic('[data-act="newCh"]'); await page.fill("#c-nom", "Karim"); await page.fill("#c-code", "1234"); await clic('[data-act="saveCh"]');
  await page.waitForSelector("tr[data-ch]");
  await clic('[data-act="newEq"]'); await page.fill("#e-nom", "Mehdi"); await clic('[data-act="saveEq"]');
  await page.waitForSelector("tr[data-eq]");
  // Déchetterie
  await clic('.side [data-nav="dech"]'); await clic('[data-act="dOsm"]'); await clic('[data-act="newDech"]');
  await page.fill("#d-nom", "Déchetterie de Montereau"); await page.fill("#d-adr", "Rue des Sablons"); await page.fill("#d-cp", "77130"); await page.fill("#d-ville", "Sablons");
  await clic('[data-act="saveDech"]'); await page.waitForSelector(".panel", { state: "detached" }); await clic('[data-act="dOsm"]'); await page.waitForSelector(".dl[data-dech]");
  // Import Excel
  const ws = XLSX.utils.aoa_to_sheet([["NOM", "Prénom", "Tél portable", "Adresse", "CP", "Ville", "Commentaire"],
    ["Martin", "Claire", "06 00 00 00 01", "12 rue Grande", "77430", "Champagne-sur-Seine", "Digicode 4512B"],
    ["Dubois", "Marc", "0600000002", "3 quai de Seine", "77670", "Saint-Mammès", ""],
    ["Lefèvre", "Nadia", "06 00 00 00 03", "8 allée des Tilleuls", "77250", "Moret-Loing-et-Orvanne", "Bâtiment B"],
    ["Bernard", "Louis", "06 00 00 00 08", "30 rue du Collège", "77130", "Montereau-Fault-Yonne", "3e étage"]]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Clients");
  fs.writeFileSync(path.join(SORTIE, "clients.xlsx"), XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
  await clic('.side [data-nav="fiches"]');
  await page.setInputFiles("#xlIn", path.join(SORTIE, "clients.xlsx"));
  await page.waitForSelector("text=Import Excel"); await shot("02-import-excel");
  await clic('[data-act="impXls"]');
  await page.waitForSelector("text=Adresses placées", { timeout: 20000 });
  await shot("03-fiches");
  await clic("tr[data-row]"); await page.waitForSelector(".panel"); await page.waitForTimeout(300); await shot("04-fiche"); await clic('.ph [data-act="closePanel"]');
  // Photo d'une fiche : image générée puis lue par l'OCR.
  const img = await ctx.newPage(); await img.setViewportSize({ width: 900, height: 600 });
  await img.setContent(`<body style="margin:40px;font:28px Arial;background:#fff;color:#111"><h2>FICHE CLIENT</h2><p>Nom : GARNIER &nbsp; Prénom : Sophie</p><p>5 rue de la Mairie</p><p>77300 Fontainebleau</p><p>Tél : 06 11 22 33 44</p><p>Infos : portail vert</p></body>`);
  await img.screenshot({ path: path.join(SORTIE, "fiche-photo.png") });
  await img.setContent(`<body style="margin:40px;font:28px Arial;background:#fff;color:#111"><h2>FICHE CLIENT</h2><p>Nom : MARTIN &nbsp; Prénom : Paul</p><p>12 rue des Lilas</p><p>77300 Fontainebleau</p><p>Tél : 06 22 33 44 55</p></body>`);
  await img.screenshot({ path: path.join(SORTIE, "fiche-photo-2.png") }); await img.close();
  await clic('.side [data-nav="fiches"]');
  await page.setInputFiles("#phIn", path.join(SORTIE, "fiche-photo.png"));
  // Fiche complète : enregistrée directement, sans validation une par une.
  await page.waitForFunction(() => F.some((f) => /garnier/i.test(f.nom)) && !S.busy && !S.charge, null, { timeout: 120000 });
  const lu = await page.evaluate(() => { const f = F.find((x) => /garnier/i.test(x.nom)); return { nom: f.nom, prenom: f.prenom, tel: f.tel, adr: f.adr, cp: f.cp, ville: f.ville, pos: aPos(f) }; });
  console.log("OCR :", JSON.stringify(lu));
  if (await page.$(".panel")) erreurs.push("fiche photo complète : panneau ouvert au lieu d'un enregistrement direct");
  await shot("09-fiche-photo");
  // Tournée importée depuis des fiches photo : chaque fiche lue rejoint la nouvelle tournée.
  await clic('.side [data-nav="tournees"]'); await clic('[data-act="newTour"]'); await page.setInputFiles("#phTour", path.join(SORTIE, "fiche-photo.png"));
  await page.waitForSelector(".charge .pbar", { timeout: 30000 }); await shot("09a-import-progression");
  await page.waitForFunction(() => S.view === "tedit" && S.td && S.td.sel.size > 0 && !S.busy && !S.charge && !LECTURE, null, { timeout: 120000 });
  const file = await page.evaluate(() => ({ envois: window.__envois || 0, lectures: window.__lectures || 0, reste: Object.keys(window.__stock || {}).length }));
  if (file.envois !== 1 || file.lectures !== 1 || file.reste !== 0) erreurs.push("import en deux temps (envoi puis lecture) : " + JSON.stringify(file));
  const tImp = await page.evaluate(() => { const t = T(S.td.id); return t && { ids: t.ids.length, imp: t.imp }; });
  if (!tImp || tImp.ids !== 1 || tImp.imp !== null) erreurs.push("tournée créée pendant l'import : " + JSON.stringify(tImp));
  const nGarnier = await page.evaluate(() => F.filter((f) => /garnier/i.test(f.nom)).length);
  if (nGarnier !== 1) erreurs.push("fiche déjà connue (même téléphone) recréée : " + nGarnier);
  const imp = await page.evaluate(() => ({ vue: S.view, n: S.td && S.td.sel.size }));
  if (imp.vue !== "tedit" || imp.n !== 1) erreurs.push("import de fiches dans une tournée : " + JSON.stringify(imp));
  await shot("09b-tournee-import-photo");
  // Hors connexion : la photo est lue sur l'appareil, fiche et tournée attendent, puis partent au retour du réseau.
  await clic('.side [data-nav="tournees"]'); await clic('[data-act="newTour"]');
  await ctx.setOffline(true);
  await page.waitForSelector("text=Hors connexion");
  await page.setInputFiles("#phTour", path.join(SORTIE, "fiche-photo-2.png"));
  await page.waitForFunction(() => S.td && S.td.sel.size > 0 && !S.charge && !LECTURE, null, { timeout: 120000 });
  const hl = await page.evaluate(() => { const db = JSON.parse(localStorage.getItem("fake-db")); return { attente: enAttente(), base: db.fiches.some((f) => /^martin$/i.test(f.nom) && f.tel === "06 22 33 44 55"), bandeau: !!document.body.textContent.includes("Hors connexion") }; });
  if (!hl.attente || hl.base || !hl.bandeau) erreurs.push("import hors connexion : " + JSON.stringify(hl));
  await shot("09c-import-hors-connexion");
  await ctx.setOffline(false);
  await page.waitForFunction(() => enAttente() === 0 && !SYNC, null, { timeout: 30000 }).catch(() => {});
  const sync = await page.evaluate(() => { const db = JSON.parse(localStorage.getItem("fake-db")), f = db.fiches.find((x) => /^martin$/i.test(x.nom) && x.tel === "06 22 33 44 55"), t = f && db.tournees.find((x) => x.arrets.includes(f.id)); return { attente: enAttente(), fiche: !!f, pos: !!(f && f.lat), tour: !!t }; });
  if (sync.attente || !sync.fiche || !sync.tour) erreurs.push("synchronisation au retour du réseau : " + JSON.stringify(sync));
  // Ouverture de l'appli sans réseau : coquille servie par le service worker, données gardées sur l'appareil.
  if (await page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller))) {
    await ctx.setOffline(true); await page.reload(); await page.waitForSelector("text=Hors connexion", { timeout: 20000 }).catch(() => {});
    const ouv = await page.evaluate(() => ({ fiches: typeof F !== "undefined" ? F.length : -1, bandeau: document.body.textContent.includes("Hors connexion") }));
    if (ouv.fiches < 1 || !ouv.bandeau) erreurs.push("ouverture hors connexion : " + JSON.stringify(ouv));
    await shot("09d-ouverture-hors-connexion"); await ctx.setOffline(false); await page.reload(); await page.waitForSelector(".side");
  } else {
    // Sans service worker dans ce test : on vérifie au moins le rechargement des données quand la base est injoignable.
    const ouv = await page.evaluate(async () => { const rpc = sb.rpc, from = sb.from; const ko = () => Promise.resolve({ data: null, error: { message: "TypeError: Failed to fetch" } });
      sb.rpc = ko; sb.from = () => ({ select: () => ({ eq: () => ({ order: ko, then: (r) => ko().then(r) }) }) });
      const n = F.length; F = []; COMPTE = null; await recharger(); const res = { fiches: F.length, avant: n, compte: !!COMPTE, hors: HORS_CACHE };
      sb.rpc = rpc; sb.from = from; await recharger(); return res; });
    if (!ouv.compte || ouv.fiches !== ouv.avant || !ouv.hors) erreurs.push("données gardées sur l'appareil : " + JSON.stringify(ouv));
  }
  // Tournée
  await clic('.side [data-nav="tournees"]'); await clic('[data-act="newTour"]');
  const picks = await page.$$eval("[data-pick]", (xs) => xs.map((x) => x.dataset.pick));
  for (const id of picks.slice(0, 4)) { await page.check(`[data-pick="${id}"]`); await page.waitForTimeout(60); }
  await page.waitForFunction(() => S.td && !S.td.calc && (S.td.ord || []).length === 4, null, { timeout: 90000 });
  const auj = await page.evaluate(() => dateLocale());
  await page.fill("#td-date", auj); await page.dispatchEvent("#td-date", "change");
  await page.selectOption("#td-cam", await page.$eval("#td-cam option:nth-child(2)", (o) => o.value));
  await page.selectOption("#td-eq0", await page.$eval("#td-eq0 option:nth-child(2)", (o) => o.value));
  // Changer de camion relance le calcul (gabarit propre à chaque camion) : attendre la fin.
  await page.waitForFunction(() => !S.td.calc, null, { timeout: 60000 });
  // Heure de départ : heure de passage à chaque étape, vérification des horaires de la déchetterie à l'heure d'arrivée.
  await page.fill("#td-depart", "07:30"); await page.dispatchEvent("#td-depart", "change");
  await page.waitForFunction(() => S.td.depart === "07:30" && document.querySelectorAll(".steps .eta").length === document.querySelectorAll(".steps li").length);
  const h = await page.evaluate(() => { const l = { nom: "Lieu", horaires: "Mo-Su 09:00-12:00,14:00-18:00" }, d = dateLocale();
    return [horaireArrivee(l, d, 600, 615), horaireArrivee(l, d, 500, 515), horaireArrivee(l, d, 750, 765), horaireArrivee(l, d, 1100, 1115), horaireArrivee({ nom: "X", horaires: "" }, d, 600, 610),
      document.querySelector(".steps .eta").textContent]; });
  if (h[0] !== "" || !/ouvre à 9h : 40 min d'attente/.test(h[1]) || !/rouvre à 14h : 1 h 30 d'attente/.test(h[2]) || !/fermée à cette heure/.test(h[3]) || h[4] !== "" || !/^[78]h/.test(h[5])) erreurs.push("horaires à l'arrivée : " + JSON.stringify(h));
  await page.waitForTimeout(500); await shot("05-tournee-editeur");
  const info = await page.evaluate(() => ({ ord: S.td.ord, routier: (S.td.trace || []).filter((l) => l.route).length, legs: (S.td.trace || []).length, alerte: S.td.alerte || "" }));
  console.log("Tournée :", JSON.stringify(info));
  // Ordre à la main : descendre le 1er arrêt, vérifier, puis le remonter (l'ordre manuel est gardé à l'enregistrement).
  await clic('.steps [data-act="mvStop"][data-i="0"][data-n="1"]');
  await page.waitForFunction(() => S.td.manuel && !S.td.calc, null, { timeout: 60000 });
  const inv = await page.evaluate(() => S.td.ord.slice(0, 2));
  if (inv[0] !== info.ord[1] || inv[1] !== info.ord[0]) throw new Error("ordre manuel non appliqué " + JSON.stringify(inv));
  await page.waitForSelector("text=Ordre choisi à la main"); await shot("05b-ordre-manuel");
  await clic('.steps [data-act="mvStop"][data-i="1"][data-n="-1"]');
  await page.waitForFunction((o) => !S.td.calc && S.td.ord.join() === o, info.ord.join(), { timeout: 60000 });
  // Glisser-déposer : la 1re étape attrapée par sa poignée et lâchée sous la 2e.
  { const h = await page.$(".steps li[data-etape] .poignee"), b1 = await h.boundingBox(), b2 = await (await page.$$(".steps li[data-etape]"))[1].boundingBox();
    const x = b1.x + b1.width / 2, y0 = b1.y + b1.height / 2, y1 = b2.y + b2.height * 0.85;
    await page.mouse.move(x, y0); await page.mouse.down();
    for (let k = 1; k <= 8; k++) await page.mouse.move(x, y0 + (y1 - y0) * k / 8);
    await shot("05c-glisser-etape"); await page.mouse.up();
    await page.waitForFunction((o) => S.td.manuel && !S.td.calc && S.td.ord[0] === o[1] && S.td.ord[1] === o[0], info.ord, { timeout: 60000 })
      .catch(() => erreurs.push("glisser-déposer : ordre non changé")); }
  // « Remettre en ordre » : retour à l'ordre calculé.
  await clic('[data-act="autoOrd"]');
  await page.waitForFunction((o) => !S.td.manuel && !S.td.calc && S.td.ord.join() === o, info.ord.join(), { timeout: 60000 })
    .catch(() => erreurs.push("remettre en ordre : ordre calculé non retrouvé"));
  await clic('[data-act="saveTour"][data-s="1"]');
  await page.waitForSelector("text=Tournée envoyée", { timeout: 60000 });
  await clic('.side [data-nav="planning"]'); await clic(`[data-act="pday"][data-d="${auj}"]`).catch(() => {});
  await page.waitForTimeout(400); await shot("06-planning-jour");
  await clic('.side [data-nav="compte"]'); await page.waitForSelector("text=Code entreprise"); await page.waitForTimeout(300); await shot("07-compte");
  // Saisie aidée de l'adresse du dépôt : la suggestion remplit aussi la position.
  await page.fill("#a-depot", ""); await page.type("#a-depot", "rue de champagne", { delay: 10 });
  await page.waitForSelector(".adr-sug li"); await shot("07b-adresse-aidee"); await page.click(".adr-sug li");
  if (!(await page.$eval("#a-lat", (e) => e.value))) erreurs.push("saisie aidée : position non remplie");
  // Types d'intervention : ajout dans Compte, renommage, archivage, puis choix sur une fiche.
  await clic('[data-act="newType"]'); await page.fill("#y-nom", "Collecte"); await page.fill("#y-duree", "12");
  await clic('[data-act="yCoul"][data-c="#1f9d6b"]');
  // Champs propres au type : un montré au chauffeur, une liste, un rempli par le chauffeur, un réservé au bureau.
  const champ = async (k, lib, type, qui, extra) => { await clic('[data-act="ycAdd"]'); await page.fill(`#yc-lib-${k}`, lib); await page.selectOption(`#yc-type-${k}`, type);
    if (extra) await page.fill(extra[0].replace("K", k), extra[1]); await page.selectOption(`#yc-qui-${k}`, qui); };
  await champ(0, "Volume estimé", "nombre", "voit", ["#yc-unite-K", "m³"]);
  await champ(1, "Logement", "choix", "voit", ["#yc-opt-K", "Maison, Immeuble, Garage"]);
  await champ(2, "Enlevé", "nombre", "remplit", ["#yc-unite-K", "m³"]); await page.fill("#yc-cat-2", "Incinérables");
  await champ(3, "Code interne", "texte", "bureau");
  await shot("07d-type-intervention"); await clic('[data-act="saveType"]');
  await page.waitForSelector(".panel", { state: "detached" });
  await clic('[data-act="newType"]'); await page.fill("#y-nom", "Livraison"); await clic('[data-act="saveType"]'); await page.waitForSelector(".panel", { state: "detached" });
  await clic('[data-act="newType"]'); await page.fill("#y-nom", "Ancien"); await clic('[data-act="saveType"]'); await page.waitForSelector(".panel", { state: "detached" });
  await page.click('.tyl:has-text("Ancien")'); await clic('[data-act="archType"]'); await page.waitForSelector(".panel", { state: "detached" });
  await page.click('.tyl:has-text("Livraison")'); await page.fill("#y-nom", "Livraison de bacs"); await clic('[data-act="saveType"]'); await page.waitForSelector(".panel", { state: "detached" });
  await page.waitForSelector("#types details"); await shot("07e-types-liste");
  const ty = await page.evaluate(() => ({ n: TYPES.length, arch: TYPES.filter((y) => y.archive).map((y) => y.nom), noms: TYPES.map((y) => y.nom), col: (TYPES.find((y) => y.nom === "Collecte") || {}).couleur, duree: (TYPES.find((y) => y.nom === "Collecte") || {}).duree, base: JSON.parse(localStorage.getItem("fake-db")).types_intervention.length }));
  const chs = await page.evaluate(() => (TYPES.find((y) => y.nom === "Collecte").champs || []).map((c) => [c.libelle, c.type, c.qui, (c.options || []).join("|"), c.unite || ""].join(":")));
  if (chs.join() !== "Volume estimé:nombre:voit::m³,Logement:choix:voit:Maison|Immeuble|Garage:,Enlevé:nombre:remplit::m³,Code interne:texte:bureau::") erreurs.push("champs du type : " + JSON.stringify(chs));
  // Fiche du 1er arrêt de la tournée envoyée : type Collecte et ses champs.
  const f1 = await page.evaluate(() => TOURS.find((t) => t.envoyee).ids[0]);
  await clic('.side [data-nav="fiches"]'); await page.click(`tr[data-row="${f1}"]`); await page.waitForSelector("#p-type_id", { state: "attached" });
  await page.click('[data-act="ficheType"]:has-text("Collecte")'); await page.waitForSelector("#champs-fiche");
  const ids = await page.evaluate(() => Object.fromEntries(TYPES.find((y) => y.nom === "Collecte").champs.map((c) => [c.libelle, c.id])));
  await page.fill(`#px-${ids["Volume estimé"]}`, "3,5"); await page.selectOption(`#px-${ids["Logement"]}`, "Maison"); await page.fill(`#px-${ids["Code interne"]}`, "SECRET-INTERNE");
  await shot("07f-fiche-champs"); await clic('[data-act="saveFiche"]'); await page.waitForSelector(".panel", { state: "detached" });
  const dn = await page.evaluate((id) => JSON.parse(localStorage.getItem("fake-db")).fiches.find((f) => f.id === id), f1);
  if (!dn.type_id || dn.donnees[ids["Volume estimé"]] !== 3.5 || dn.donnees[ids["Logement"]] !== "Maison") erreurs.push("champs de la fiche non enregistrés : " + JSON.stringify(dn.donnees));
  // Lecture d'un document : les champs du type sont remplis d'après leurs intitulés.
  const luC = await page.evaluate(() => champsDepuisTexte("Nom : FLORES\nVolume estimé 3,00\nLogement : maison\nCode interne : AB12", TYPES.find((y) => y.nom === "Collecte").champs));
  if (luC[ids["Volume estimé"]] !== 3 || luC[ids["Logement"]] !== "Maison" || luC[ids["Code interne"]] !== "AB12") erreurs.push("lecture des champs : " + JSON.stringify(luC));
  await clic('.side [data-nav="compte"]'); await page.waitForSelector("#types");
  // Tournée type : gardée depuis la tournée envoyée, puis relancée (Tournées et Planning) autant de fois que voulu.
  await clic('.side [data-nav="tournees"]'); const t0 = await page.evaluate(() => TOURS.find((t) => t.envoyee));
  await page.click(`tr[data-tour="${t0.id}"]`); await clic('[data-act="versModele"]'); await page.waitForSelector("#td-modele");
  await page.fill("#td-modele", "Bacs secteur nord"); await shot("05d-tournee-type"); await clic('[data-act="saveTour"]');
  await page.waitForSelector("text=Tournée type enregistrée", { timeout: 60000 }); await page.waitForSelector('[data-modele]');
  const mo = await page.evaluate(() => ({ n: MODELES.length, nom: MODELES[0].modele, ids: MODELES[0].ids.join(), date: MODELES[0].date, tours: TOURS.length, base: JSON.parse(localStorage.getItem("fake-db")).tournees.filter((t) => t.modele).length }));
  if (mo.n !== 1 || mo.nom !== "Bacs secteur nord" || mo.ids !== t0.ids.join() || mo.date || mo.base !== 1) erreurs.push("tournée type : " + JSON.stringify(mo));
  await shot("05e-tournees-types"); await clic('.unp [data-act="lancerModele"]'); await page.waitForSelector("#td-date");
  const lz = await page.evaluate(() => ({ sel: S.td.sel.size, id: S.td.id, modele: !!S.td.estModele, cam: S.td.cam === MODELES[0].cam }));
  if (lz.sel !== t0.ids.length || lz.id || lz.modele || !lz.cam) erreurs.push("lancer une tournée type : " + JSON.stringify(lz));
  const dem = await page.evaluate(() => addDays(dateLocale(), 1)); await page.fill("#td-date", dem); await page.dispatchEvent("#td-date", "change");
  await clic('[data-act="saveTour"][data-s="0"]'); await page.waitForSelector("text=Tournée enregistrée", { timeout: 60000 });
  const lc = await page.evaluate((d) => { const n = TOURS.filter((t) => t.date === d); return { n: n.length, ids: n[0] && n[0].ids.join(), modele: n[0] && n[0].modele, mod: MODELES.length }; }, dem);
  if (lc.n !== 1 || lc.ids !== t0.ids.join() || lc.modele || lc.mod !== 1) erreurs.push("tournée lancée : " + JSON.stringify(lc));
  await clic('.side [data-nav="planning"]'); await clic(`[data-act="pday"][data-d="${dem}"]`).catch(() => {});
  await page.waitForSelector('.pgrid [data-act="lancerModele"]'); await clic('.pgrid [data-act="lancerModele"]'); await page.waitForSelector("#td-date");
  if ((await page.evaluate(() => S.td.date)) !== dem) erreurs.push("lancer depuis le Planning : jour non repris");
  await clic('[data-nav="planning"]');
  await clic('.side [data-nav="compte"]'); await page.waitForSelector("#types");
  if (ty.n !== 3 || ty.base !== 3 || ty.arch.join() !== "Ancien" || !ty.noms.includes("Livraison de bacs") || ty.col !== "#1f9d6b" || ty.duree !== 12) erreurs.push("types d'intervention : " + JSON.stringify(ty));
  // Gabarit propre à chaque camion.
  await clic('.side [data-nav="chauffeurs"]'); await clic("[data-cam]"); await page.waitForSelector("#k-hauteur");
  await page.fill("#k-hauteur", "4,1"); await page.selectOption("#k-type", "poids_lourd"); await shot("07c-camion-gabarit"); await clic('[data-act="saveCam"]');
  await page.waitForSelector(".panel", { state: "detached" });
  if (!(await page.evaluate(() => CAM.some((c) => c.veh && c.veh.hauteur === 4.1 && c.veh.type === "poids_lourd")))) erreurs.push("gabarit du camion non enregistré");
  // Déchetteries : choix sur la carte autour du dépôt, puis import d'une liste.
  await clic('.side [data-nav="dech"]'); const nDech = await page.evaluate(() => DECH.length);
  await clic('[data-act="dOsm"]'); await page.waitForSelector(".osm-l input:not([disabled])");
  // Recherche par nom dans la vue d'ajout : le lieu apparaît sur la carte et dans la liste.
  await page.fill("#dCherche", "dechetterie moret"); await page.press("#dCherche", "Enter");
  await page.waitForSelector(".osm-l.trouve"); await page.waitForSelector("#osmMap .pin.trouve");
  await page.check(".osm-l:not(.trouve) input:not([disabled])"); await page.waitForTimeout(300); await shot("07d-dechetteries-carte");
  await clic('[data-act="dOsmAjout"]'); await page.waitForSelector("text=déchetterie ajoutée", { timeout: 15000 });
  fs.writeFileSync(path.join(SORTIE, "dech.csv"), "Nom;Adresse;Code postal;Ville;Horaires\nDéchetterie de Moret;Rue des Prés;77250;Moret;Lun-sam\n");
  await page.setInputFiles("#dxIn", path.join(SORTIE, "dech.csv")); await page.waitForSelector('[data-act="dImpOui"]:not([disabled])'); await shot("07e-dechetteries-import");
  if (!(await page.isVisible("text=Déchetterie de Moret"))) erreurs.push("import déchetteries : accents mal lus");
  await clic('[data-act="dImpOui"]'); await page.waitForFunction((n) => DECH.length === n + 2 && !S.busy, nDech, { timeout: 15000 });
  // Ajout à la main : recherche par nom, horaires jour par jour.
  await page.waitForSelector(".toast", { state: "detached", timeout: 10000 }).catch(() => {});
  await clic('[data-act="dOsm"]'); await clic('[data-act="newDech"]'); await page.type("#d-cherche", "dechetterie moret", { delay: 10 });
  await page.waitForSelector(".adr-sug li"); await page.click(".adr-sug li");
  if ((await page.inputValue("#d-nom")) !== "Déchetterie de Moret-Veneux" || (await page.inputValue("#d-ville")) !== "Moret-Loing-et-Orvanne") erreurs.push("recherche du lieu : champs non remplis");
  await page.fill("#h-0-0", "09:00"); await page.fill("#h-0-1", "12:00"); await page.fill("#h-0-2", "14:00"); await page.fill("#h-0-3", "18:00");
  await clic('[data-act="horCopie"]'); await page.fill("#h-5-0", "09:00"); await page.fill("#h-5-1", "12:00"); await shot("07f-dechetterie-horaires");
  await clic('[data-act="saveDech"]'); await page.waitForSelector(".panel", { state: "detached" });
  const hor = await page.evaluate(() => { const d = DECH.find((x) => x.nom === "Déchetterie de Moret-Veneux"); return d && { h: d.horaires, pos: aPos(d), dim: ouvertureJour(d, "2026-12-06"), lun: ouvertureJour(d, "2026-12-07") }; });
  if (!hor || hor.h !== "Mo-Fr 09:00-12:00,14:00-18:00; Sa 09:00-12:00" || !hor.pos || hor.dim !== "fermée ce jour" || hor.lun !== "9h–12h, 14h–18h") erreurs.push("horaires structurés : " + JSON.stringify(hor));
  if ((await page.evaluate(() => DECH.length)) !== nDech + 3) erreurs.push(
"déchetteries non ajoutées " + JSON.stringify(await page.evaluate(() => DECH.map((d) => d.nom))) + " avant " + nDech);
  // Carte principale : liste à côté, un clic sur un repère ouvre la fiche à droite.
  await clic('[data-act="dOsm"]'); await page.waitForSelector(".dl[data-dech]"); await page.waitForSelector(".dcarte .pin.dech");
  if ((await page.$$(".dl[data-dech]")).length !== nDech + 3) erreurs.push("liste à côté de la carte incomplète");
  await shot("07g-dechetteries-liste");
  await page.click(".dcarte .pin.dech"); await page.waitForSelector(".panel #d-nom");
  if (!(await page.inputValue("#d-nom"))) erreurs.push("clic sur la carte : fiche non ouverte");
  if (await page.$(".scrim")) erreurs.push("fiche déchetterie : voile gris sur la page");
  const autre = await page.evaluate(() => DECH.find((d) => d.id !== S.form.id).id);
  await page.click(`.dl[data-dech="${autre}"]`); await page.waitForFunction((id) => S.form && S.form.id === id && document.querySelector(".dl.on")?.dataset.dech === id, autre);
  await shot("07h-dechetterie-fiche"); await clic('.panel [data-act="closePanel"]'); await page.waitForSelector(".panel", { state: "detached" });
  await clic('.side [data-nav="compte"]'); await page.waitForSelector("text=Code entreprise");
  // RGPD : export Excel et JSON.
  for (const [act, ext] of [["exportXlsx", ".xlsx"], ["exportJson", ".json"]]) {
    const [dl] = await Promise.all([page.waitForEvent("download"), clic(`[data-act="${act}"]`)]);
    const f = path.join(SORTIE, "export" + ext); await dl.saveAs(f);
    if (ext === ".xlsx") { const wb = XLSX.read(fs.readFileSync(f)); if (!wb.SheetNames.includes("Fiches") || XLSX.utils.sheet_to_json(wb.Sheets.Fiches).length < 5) erreurs.push("export Excel incomplet"); }
    else { const j = JSON.parse(fs.readFileSync(f, "utf8")); if (j.fiches.length < 5 || !j.tournees.length) erreurs.push("export JSON incomplet"); }
  }
  // Suppression : le nom doit être tapé, puis deux confirmations.
  await page.click("#zone-suppr summary"); await page.fill("#del-nom", "Collecte Démo");
  await clic('[data-act="supprimerEntreprise"]'); await clic('[data-act="supprimerEntreprise"]');
  await page.waitForSelector("text=Votre compte et ses données ont été supprimés", { timeout: 10000 });
  await page.goto("http://localhost:8765/admin/"); await page.waitForSelector(".pday");

  // Chauffeur (téléphone)
  const tel = await ctx.newPage(); await tel.setViewportSize({ width: 390, height: 844 });
  tel.on("pageerror", (e) => erreurs.push("chauffeur pageerror " + e.message));
  tel.on("console", (m) => { if (m.type() === "error" && !/favicon|fonts|404|ERR_FAILED/.test(m.text())) erreurs.push("chauffeur console " + m.text()); });
  await tel.goto("http://localhost:8765/chauffeur/");
  await tel.fill("#ent", "demo-001"); await tel.click('[data-act="ent"]');
  await tel.waitForSelector('[data-act="pick"]'); await tel.click('[data-act="pick"]'); await tel.fill("#pin", "1234");
  await tel.screenshot({ path: `${SORTIE}/10-chauffeur-connexion.png` });
  await tel.click('[data-act="login"]');
  await tel.waitForSelector(".tc"); await tel.screenshot({ path: `${SORTIE}/11-chauffeur-tournees.png` });
  await tel.click(".tc"); await tel.waitForSelector(".stepcard"); await tel.waitForTimeout(600);
  await tel.screenshot({ path: `${SORTIE}/12-chauffeur-etape.png` });
  // Photo de preuve : réduite, horodatée, envoyée ; visible ensuite au bureau.
  if (!(await tel.$(".stepcard .mono"))) erreurs.push("chauffeur : heure d'arrivée prévue absente");
  await tel.setInputFiles("#photoPreuve", path.join(SORTIE, "fiche-photo.png"));
  await tel.waitForSelector("text=Prise le"); await tel.waitForFunction(() => (localStorage.getItem("ch-photos") || "[]") === "[]", null, { timeout: 10000 }).catch(() => erreurs.push("photo de preuve restée en attente"));
  await tel.screenshot({ path: `${SORTIE}/12b-chauffeur-photo.png` });
  const pr = await tel.evaluate(() => { const p = (JSON.parse(localStorage.getItem("fake-db")).preuves || [])[0]; return p && { n: p.image.length, debut: p.image.slice(0, 23), arret: p.arret }; });
  if (!pr || pr.debut !== "data:image/jpeg;base64," || pr.n > 850000) erreurs.push("photo de preuve non enregistrée : " + JSON.stringify(pr));
  // Champs du type : montrés au chauffeur (jamais ceux du bureau), et à remplir sur place.
  const txt = await tel.textContent(".stepcard");
  if (!/Volume estimé/.test(txt) || !/3,5 m³/.test(txt) || /SECRET-INTERNE|Code interne/.test(txt)) erreurs.push("champs montrés au chauffeur : " + txt.slice(0, 300));
  await tel.fill(".a-remplir input[type=text]", "2"); await tel.click('[data-act="saveDonnees"]'); await tel.waitForTimeout(400);
  await tel.screenshot({ path: `${SORTIE}/12c-chauffeur-champs.png`, fullPage: true });
  const sv = await tel.evaluate(() => { const db = JSON.parse(localStorage.getItem("fake-db")), y = db.types_intervention.find((x) => x.nom === "Collecte"), c = y.champs.find((x) => x.libelle === "Enlevé");
    return db.tournees.flatMap((t) => Object.values(t.saisies || {}).map((d) => d[c.id])).filter((v) => v != null).concat(db.fiches.map((f) => f.donnees && f.donnees[c.id]).filter((v) => v != null)); });
  if (sv.join() !== "2") erreurs.push("saisie du chauffeur non enregistrée : " + JSON.stringify(sv));
  // Départ : compteur du camion relevé avec « Je pars ».
  // Plus bas que le dernier relevé du camion (relevé précédent faux) : accepté après confirmation.
  await tel.evaluate(() => { CT().compteur = 130000; render(); });
  await tel.fill("#cpt-depart", "120 000"); await tel.click('[data-act="pointer"][data-q="depart"]'); await tel.waitForSelector("text=Touchez encore pour confirmer");
  if (await tel.$("text=Parti du dépôt à")) erreurs.push("compteur plus bas accepté sans confirmation");
  await tel.click('[data-act="pointer"][data-q="depart"]'); await tel.waitForSelector("text=Parti du dépôt à");
  await tel.click('.dock [data-v="ok"]'); await tel.waitForTimeout(400);
  // « Je n'y vais pas » : motif facultatif, passage direct à l'étape suivante, kilomètres retirés de l'estimation.
  const kmAvant = await tel.evaluate(() => km(seqFaite(CT())));
  await tel.click('[data-act="sautOui"]'); await tel.fill("#motif", "Route barrée"); await tel.screenshot({ path: `${SORTIE}/12d-chauffeur-saut.png` });
  await tel.click('[data-act="sauter"]'); await tel.waitForTimeout(400);
  const sa = await tel.evaluate(() => { const t = CT(), db = JSON.parse(localStorage.getItem("fake-db")).tournees.find((x) => x.id === t.id); return { i: t.i, st: db.statuts[t.ids[1]], motif: db.motifs && db.motifs[t.ids[1]], km: km(seqFaite(t)) }; });
  if (sa.i !== 2 || sa.st !== "saute" || sa.motif !== "Route barrée" || !(sa.km < kmAvant)) erreurs.push("étape sautée : " + JSON.stringify({ ...sa, kmAvant }));
  // Départ noté tout seul à la 1re étape traitée ; retour au dépôt pointé à la fin du parcours.
  await tel.click('[data-act="mode"][data-m="tout"]'); await tel.waitForTimeout(600);
  await tel.screenshot({ path: `${SORTIE}/13-chauffeur-parcours.png` });
  // Retour : compteur inférieur au départ refusé, puis bon compteur.
  await tel.fill("#cpt-retour", "119000"); await tel.click('[data-act="pointer"][data-q="retour"]'); await tel.waitForSelector("text=au moins celui du départ");
  await tel.fill("#cpt-retour", "120065"); await tel.click('[data-act="pointer"][data-q="retour"]'); await tel.waitForSelector("text=Rentré au dépôt à");
  await tel.waitForFunction(() => (localStorage.getItem("ch-pointages") || "[]") === "[]", null, { timeout: 10000 }).catch(() => erreurs.push("pointage resté en attente"));
  await tel.screenshot({ path: `${SORTIE}/13b-chauffeur-retour.png`, fullPage: true });
  // Fiche de synthèse du chauffeur : m³ par catégorie (arrêts faits), remarque de fin de tournée.
  await tel.click('[data-act="synth"]'); await tel.waitForSelector("#remarque");
  const sy = await tel.textContent("#main"); if (!/Incinérables/.test(sy) || !/2 m³/.test(sy)) erreurs.push("fiche de synthèse chauffeur : " + sy.replace(/\s+/g, " ").slice(0, 300));
  await tel.fill("#remarque", "Benne pleine au retour"); await tel.click('[data-act="saveRemarque"]'); await tel.waitForSelector("text=Remarque enregistrée");
  await tel.screenshot({ path: `${SORTIE}/13c-chauffeur-synthese.png`, fullPage: true });
  if ((await tel.evaluate(() => JSON.parse(localStorage.getItem("fake-db")).tournees.find((x) => x.remarque)?.remarque)) !== "Benne pleine au retour") erreurs.push("remarque non enregistrée");
  await tel.click('[data-act="synth"][data-v="0"]');
  const po = await tel.evaluate(() => { const db = JSON.parse(localStorage.getItem("fake-db")), t = db.tournees.find((x) => x.parti_le);
    if (t) { t.parti_le = new Date(new Date(t.rentre_le) - 3 * 3600000 - 25 * 60000).toISOString(); localStorage.setItem("fake-db", JSON.stringify(db)); }  // tournée de 3 h 25
    return t ? { parti: !!t.parti_le, rentre: !!t.rentre_le, km: [t.km_depart, t.km_retour] } : null; });
  if (!po || !po.parti || !po.rentre || po.km.join() !== "120000,120065") erreurs.push("heures de départ et de retour non enregistrées : " + JSON.stringify(po));
  await tel.click('[data-z="fs"]'); await tel.waitForTimeout(600); await tel.screenshot({ path: `${SORTIE}/14-chauffeur-plein-ecran.png` });
  await tel.keyboard.press("Escape"); await tel.waitForTimeout(1200);
  // Retour au bureau : l'avancement remonte.
  await page.reload(); await page.waitForSelector(".pday");
  await clic('.side [data-nav="tournees"]'); await page.waitForSelector("text=En cours");
  await shot("08-tournees-en-cours");
  await page.click("tr[data-tour]:has-text('En cours')"); await clic('[data-act="voirPreuve"]'); await page.waitForSelector(".preuve-img");
  await page.waitForTimeout(300); await shot("08b-photo-preuve"); await clic('.panel [data-act="closePanel"]');
  // Saisies du passage corrigées au bureau ; elles restent attachées à cette tournée.
  await clic('[data-act="voirSaisie"]'); await page.waitForSelector("#sx-" + ids["Enlevé"]); await page.fill("#sx-" + ids["Enlevé"], "2,5");
  await shot("08e-saisie-passage"); await clic('[data-act="saveSaisie"]'); await page.waitForSelector("text=Saisies enregistrées");
  if ((await page.evaluate((c) => JSON.parse(localStorage.getItem("fake-db")).tournees.flatMap((t) => Object.values(t.saisies || {}).map((d) => d[c])).filter((v) => v != null).join(), ids["Enlevé"])) !== "2.5") erreurs.push("correction de la saisie au bureau");
  // Fiche de synthèse du bureau, imprimable.
  await clic('[data-act="voirSynth"]'); await page.waitForSelector(".synthese");
  const sa2 = await page.textContent(".synthese");
  if (!/Incinérables/.test(sa2) || !/2,5 m³/.test(sa2) || !/Benne pleine au retour/.test(sa2) || !/Route barrée/.test(sa2) || !/120\s?065/.test(sa2)) erreurs.push("fiche de synthèse bureau : " + sa2.replace(/\s+/g, " ").slice(0, 500));
  await shot("08c-synthese"); await page.emulateMedia({ media: "print" }); await shot("08d-synthese-impression"); await page.emulateMedia({ media: "screen" });
  await clic('[data-act="synthRetour"]'); await page.waitForSelector('[data-act="voirSynth"]');
  // Bilan du mois : arrêts faits, photo, totaux des champs « nombre » du type.
  await clic('.side [data-nav="bilan"]'); await page.waitForSelector(".bstats"); await shot("09-bilan");
  const bt = await page.textContent("#main");
  if (!/Photos de preuve/.test(bt) || !/Enlevé : 2,5 m³/.test(bt) || !/CO2 émis/.test(bt)) erreurs.push("bilan : " + bt.replace(/\s+/g, " ").slice(0, 400));
  if (!/Fiches d.intervention/.test(bt) || /Déchets par commune/.test(bt)) erreurs.push("bilan : fiches d'intervention absentes");
  { const dl2 = page.waitForEvent("download"); await clic('[data-act="fichesXlsx"]'); const f2 = await dl2; const p2 = path.join(SORTIE, "fiches.xlsx"); await f2.saveAs(p2);
    const wb2 = XLSX.read(fs.readFileSync(p2)); const l2 = XLSX.utils.sheet_to_json(wb2.Sheets[wb2.SheetNames[0]], { header: 1 });
    const tete = (l2[0] || []).join("|");
    if (!/^Date\|Tournée\|Chauffeur/.test(tete) || !/Commune/.test(tete) || !/m³/.test(tete) || !l2.slice(1).some((r) => r.includes(2.5))) erreurs.push("export Excel des fiches : " + JSON.stringify(l2.slice(0, 3)).slice(0, 600)); }
  await clic('[data-act="fichesImp"]'); await page.waitForSelector(".fiche-int"); await shot("09b-fiches-intervention");
  { const fi = await page.textContent("#main"); if (!/2,5/.test(fi)) erreurs.push("fiches imprimables : " + fi.replace(/\s+/g, " ").slice(0, 400)); }
  await clic('.side [data-nav="bilan"]'); await page.waitForSelector(".bstats");
  if (!/temps réel/.test(bt) || !/Par chauffeur/.test(bt)) erreurs.push("bilan : temps réel absent : " + bt.replace(/\s+/g, " ").slice(0, 600));
  const tr = await page.evaluate(() => { const t = TOURS.find((x) => x.rentre); return t && tempsTournee(t); });
  if (!tr || !tr.reel || tr.min !== 205) erreurs.push("temps réel de la tournée : " + JSON.stringify(tr));
  const kr = await page.evaluate(() => { const t = TOURS.find((x) => x.rentre); return kmTournee(t); });
  if (!kr.reel || kr.km !== 65 || !/au compteur/.test(bt) || !/Pas allé/.test(bt)) erreurs.push("km au compteur : " + JSON.stringify(kr));
  await clic('[data-act="bper"][data-p="sem"]'); await page.waitForSelector("text=Semaine du"); await shot("09c-bilan-semaine");
  if (!(await page.$(".bstats"))) erreurs.push("bilan de la semaine vide");
  await clic('[data-act="bper"][data-p="mois"]');
  const dl = page.waitForEvent("download"); await clic('[data-act="bilanCsv"]'); const fic = await dl;
  if (!/^bilan-\d{4}-\d{2}\.csv$/.test(fic.suggestedFilename())) erreurs.push("export du bilan : " + fic.suggestedFilename());
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); await shot("09b-bilan-mobile"); await page.setViewportSize({ width: 1280, height: 860 });
  // Historique de la fiche : chaque passage avec ses saisies.
  await clic('.side [data-nav="fiches"]'); await page.click(`tr[data-row="${f1}"]`); await page.waitForSelector(".hist");
  if (!/Enlevé : 2,5/.test(await page.textContent(".hist"))) erreurs.push("historique de la fiche sans les saisies : " + (await page.textContent(".hist")).slice(0, 200));
  await shot("09d-fiche-historique"); await clic('.panel [data-act="closePanel"]');
  // Vitrine et connexion
  const v = await ctx.newPage(); v.on("pageerror", (e) => erreurs.push("vitrine " + e.message));
  await v.goto("http://localhost:8765/"); await v.screenshot({ path: `${SORTIE}/20-vitrine.png`, fullPage: true });
  await v.setViewportSize({ width: 390, height: 844 }); await v.reload(); await v.screenshot({ path: `${SORTIE}/21-vitrine-mobile.png` });
  await v.goto("http://localhost:8765/connexion.html?o=inscription"); await v.screenshot({ path: `${SORTIE}/22-inscription.png` });
  if (envoisPosthog) erreurs.push(`PostHog appelé sans consentement (${envoisPosthog} requêtes)`);
  // Bandeau cookies : visiteur neuf, rien n'est envoyé avant l'accord.
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 } });
  await c2.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  let ph2 = 0; await c2.route(/posthog\.com/, (r) => { ph2++; r.fulfill({ body: "{}", contentType: "application/json" }); });
  const n = await c2.newPage(); n.on("pageerror", (e) => erreurs.push("cookies " + e.message));
  await n.goto("http://localhost:8765/?cookies=neuf"); await n.waitForSelector("#tp-cookies");
  await n.waitForTimeout(500); if (ph2 || (await n.evaluate(() => !!window.posthog))) erreurs.push("PostHog chargé avant l'accord");
  await n.screenshot({ path: `${SORTIE}/23-bandeau-cookies.png` });
  await n.click('[data-suivi="oui"]'); await n.waitForFunction(() => window.posthog && window.posthog.__loaded, null, { timeout: 10000 });
  await n.evaluate(() => Suivi.evenement("test_e2e")); await n.waitForTimeout(1500);
  if (!ph2) erreurs.push("PostHog n'envoie rien après l'accord");
  await n.reload(); await n.waitForTimeout(400); if (await n.$("#tp-cookies")) erreurs.push("bandeau réaffiché après le choix");
  await n.click('a[href="#cookies-choix"]'); await n.click('[data-suivi="non"]');
  if (await n.evaluate(() => Object.keys(localStorage).some((k) => /^ph_/.test(k)) || /ph_/.test(document.cookie))) erreurs.push("traces PostHog restées après refus");
  console.log("PostHog : requêtes après accord =", ph2);
  await c2.close();
  await b.close(); srv.close();
  console.log(erreurs.length ? "ERREURS :\n" + erreurs.join("\n") : "parcours : OK (aucune erreur JavaScript)");
  process.exit(erreurs.length ? 1 : 0);
})().catch((e) => { console.error("ÉCHEC", e.message, "\n" + erreurs.join("\n")); srv.close(); process.exit(1); });
