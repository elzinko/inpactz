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
    const q = new URL(r.request().url()).searchParams.get("q").toLowerCase();
    const k = Object.keys(COORDS).find((x) => q.includes(x));
    const feats = k ? [{ geometry: { coordinates: [COORDS[k][1], COORDS[k][0]] }, properties: { label: q, score: 0.9 } }] : [];
    r.fulfill({ body: JSON.stringify({ features: feats }), contentType: "application/json" });
  });
  // PostHog : aucun envoi réel ; on compte les requêtes.
  let envoisPosthog = 0;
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
  await clic('.side [data-nav="dech"]'); await clic('[data-act="newDech"]');
  await page.fill("#d-nom", "Déchetterie de Montereau"); await page.fill("#d-adr", "Rue des Sablons"); await page.fill("#d-cp", "77130"); await page.fill("#d-ville", "Sablons");
  await clic('[data-act="saveDech"]'); await page.waitForSelector("tr[data-dech]");
  // Import Excel
  const ws = XLSX.utils.aoa_to_sheet([["NOM", "Prénom", "Tél portable", "Adresse", "CP", "Ville", "Commentaire"],
    ["Martin", "Claire", "06 00 00 00 01", "12 rue Grande", "77430", "Champagne-sur-Seine", "Digicode 4512B"],
    ["Dubois", "Marc", "0600000002", "3 quai de Seine", "77670", "Saint-Mammès", ""],
    ["Lefèvre", "Nadia", "06 00 00 00 03", "8 allée des Tilleuls", "77250", "Moret-Loing-et-Orvanne", "Bâtiment B"],
    ["Bernard", "Louis", "06 00 00 00 08", "30 rue du Collège", "77130", "Montereau-Fault-Yonne", "3e étage"]]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Clients");
  fs.writeFileSync(path.join(SORTIE, "clients.xlsx"), XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
  await clic('.side [data-nav="import"]');
  await page.setInputFiles("#xlIn", path.join(SORTIE, "clients.xlsx"));
  await page.waitForSelector("text=Import Excel"); await shot("02-import-excel");
  await clic('[data-act="impXls"]');
  await page.waitForSelector("text=Adresses placées", { timeout: 20000 });
  await shot("03-fiches");
  await clic("tr[data-row]"); await page.waitForSelector(".panel"); await page.waitForTimeout(300); await shot("04-fiche"); await clic('.ph [data-act="closePanel"]');
  // Photo d'une fiche : image générée puis lue par l'OCR.
  const img = await ctx.newPage(); await img.setViewportSize({ width: 900, height: 600 });
  await img.setContent(`<body style="margin:40px;font:28px Arial;background:#fff;color:#111"><h2>FICHE CLIENT</h2><p>Nom : GARNIER &nbsp; Prénom : Sophie</p><p>5 rue de la Mairie</p><p>77300 Fontainebleau</p><p>Tél : 06 11 22 33 44</p><p>Infos : portail vert</p></body>`);
  await img.screenshot({ path: path.join(SORTIE, "fiche-photo.png") }); await img.close();
  await clic('.side [data-nav="import"]');
  await page.setInputFiles("#phIn", path.join(SORTIE, "fiche-photo.png"));
  await page.waitForSelector(".panel #p-nom", { timeout: 120000 });
  const lu = await page.evaluate(() => ({ nom: $("#p-nom").value, prenom: $("#p-prenom").value, tel: $("#p-tel").value, adr: $("#p-adr").value, cp: $("#p-cp").value, ville: $("#p-ville").value }));
  console.log("OCR :", JSON.stringify(lu));
  await shot("09-fiche-photo");
  await clic('[data-act="saveFiche"]'); await page.waitForSelector(".panel", { state: "detached" });
  // Tournée
  await clic('.side [data-nav="tournees"]'); await clic('[data-act="newTour"]');
  const picks = await page.$$eval("[data-pick]", (xs) => xs.map((x) => x.dataset.pick));
  for (const id of picks.slice(0, 4)) { await page.check(`[data-pick="${id}"]`); await page.waitForTimeout(60); }
  await page.waitForFunction(() => S.td && !S.td.calc && (S.td.ord || []).length === 4, null, { timeout: 90000 });
  const auj = await page.evaluate(() => dateLocale());
  await page.fill("#td-date", auj); await page.dispatchEvent("#td-date", "change");
  await page.selectOption("#td-cam", await page.$eval("#td-cam option:nth-child(2)", (o) => o.value));
  await page.selectOption("#td-eq0", await page.$eval("#td-eq0 option:nth-child(2)", (o) => o.value));
  await page.waitForTimeout(500); await shot("05-tournee-editeur");
  // Feuille de route imprimable.
  await page.evaluate(() => { window.print = () => {}; });
  await clic('[data-act="printTour"]');
  const lignes = await page.$$eval("#impression tbody tr", (xs) => xs.length);
  if (lignes !== 5) erreurs.push("feuille de route : " + lignes + " lignes au lieu de 5");
  await page.emulateMedia({ media: "print" }); await page.screenshot({ path: `${SORTIE}/05c-feuille-route.png`, fullPage: true }); await page.emulateMedia({ media: "screen" });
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
  await clic('[data-act="saveTour"][data-s="1"]');
  await page.waitForSelector("text=Tournée envoyée", { timeout: 60000 });
  await clic('.side [data-nav="planning"]'); await clic(`[data-act="pday"][data-d="${auj}"]`).catch(() => {});
  await page.waitForTimeout(400); await shot("06-planning-jour");
  await clic('[data-act="printDay"]');
  if ((await page.$$eval("#impression .feuille", (xs) => xs.length)) !== 1) erreurs.push("feuilles du jour absentes");
  // Copier la journée à J+7 (tournées à renvoyer), puis revenir au jour.
  await clic('[data-act="copyDay"]'); await clic('[data-act="copyDayGo"]');
  await page.waitForSelector("text=copiée", { timeout: 10000 });
  const copie = await page.evaluate((a) => TOURS.filter((t) => t.date === addDays(a, 7) && !t.envoyee).length, auj);
  if (copie !== 1) erreurs.push("copie de la journée : " + copie);
  await shot("06b-journee-copiee");
  await clic(`[data-act="pday"][data-d="${auj}"]`).catch(() => {});
  await clic('.side [data-nav="compte"]'); await page.waitForSelector("text=Code entreprise"); await page.waitForTimeout(300); await shot("07-compte");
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
  await tel.click('[data-act="gps"][data-g="waze"]');
  await tel.click(".tc"); await tel.waitForSelector(".stepcard");
  if (!(await tel.$('.stepcard a[href^="https://waze.com/ul?ll="]'))) erreurs.push("lien Waze absent");
  if (!(await tel.$('.stepcard a[href^="sms:0600000002?&body="]'))) erreurs.push("lien SMS absent"); await tel.waitForTimeout(600);
  await tel.screenshot({ path: `${SORTIE}/12-chauffeur-etape.png` });
  // Hors connexion : le marquage est gardé et signalé, puis envoyé au retour du réseau.
  await ctx.setOffline(true);
  await tel.click('.dock [data-v="ok"]'); await tel.waitForSelector(".horsligne");
  await tel.screenshot({ path: `${SORTIE}/12b-chauffeur-hors-ligne.png` });
  await ctx.setOffline(false);
  await tel.waitForSelector(".horsligne", { state: "detached", timeout: 15000 }).catch(() => erreurs.push("bandeau hors connexion resté affiché"));
  await tel.waitForTimeout(400);
  await tel.click('.dock [data-v="ko"]'); await tel.waitForTimeout(400);
  await tel.click('[data-act="mode"][data-m="tout"]'); await tel.waitForTimeout(600);
  await tel.screenshot({ path: `${SORTIE}/13-chauffeur-parcours.png` });
  if (!(await tel.$('a[href*="google.com/maps/dir/"][href*="waypoints="]'))) erreurs.push("suite du trajet Google Maps absente");
  await tel.click('[data-z="fs"]'); await tel.waitForTimeout(600); await tel.screenshot({ path: `${SORTIE}/14-chauffeur-plein-ecran.png` });
  await tel.keyboard.press("Escape"); await tel.waitForTimeout(1200);
  // Retour au bureau : l'avancement remonte.
  await page.reload(); await page.waitForSelector(".pday");
  await clic('.side [data-nav="tournees"]'); await page.waitForSelector("text=En cours");
  await shot("08-tournees-en-cours");
  await clic('.side [data-nav="planning"]'); await clic(`[data-act="pday"][data-d="${auj}"]`).catch(() => {});
  await page.waitForSelector("text=pas fait", { timeout: 5000 }).catch(() => erreurs.push("arrêt pas fait non signalé au planning"));
  await shot("08b-planning-pas-fait");
  await clic(".tcard"); await clic('[data-act="koTour"]');
  await page.waitForFunction(() => S.td && !S.td.id && S.td.sel.size === 1 && !S.td.calc && (S.td.ord || []).length === 1, null, { timeout: 30000 })
    .catch(() => erreurs.push("tournée des pas faits non préparée"));
  await shot("08c-tournee-pas-faits");
  await clic('.side [data-nav="fiches"]'); await clic('[data-sort="passe"]'); await clic('[data-sort="passe"]');
  const premier = await page.$eval("tbody tr td:nth-child(9)", (e) => e.textContent.replace("Dernier passage : ", ""));
  if (/Jamais/.test(premier)) erreurs.push("dernier passage non trié : " + premier);
  await shot("08d-fiches-dernier-passage");
  // Fin de tournée côté chauffeur : bilan et retour au dépôt.
  await tel.click('[data-act="mode"][data-m="un"]');
  for (let k = 0; k < 6 && !(await tel.$(".bilan")); k++) { await tel.click('.dock [data-v="ok"]'); await tel.waitForTimeout(250); }
  if (!(await tel.$(".bilan a[href*='waze.com']"))) erreurs.push("bilan de fin de tournée absent");
  await tel.screenshot({ path: `${SORTIE}/15-chauffeur-bilan.png` });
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
