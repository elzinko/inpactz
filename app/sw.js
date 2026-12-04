// Garde les applis disponibles hors connexion (dernière version vue).
// Réseau d'abord, cache en secours. La base (Supabase), la carte et le routage restent en ligne.
const CACHE = "itinerez-v35";
const COQUILLE = [
  "/chauffeur/", "/chauffeur/index.html", "/chauffeur/chauffeur.js", "/chauffeur/chauffeur.css", "/chauffeur/manifest.webmanifest",
  "/admin/", "/admin/index.html", "/admin/admin.js", "/admin/compte.js", "/admin/dechetteries.js", "/admin/imports.js", "/admin/activites.js", "/admin/admin.css", "/admin/manifest.webmanifest",
  "/lib/config.js", "/lib/commun.js", "/lib/commun.css", "/lib/bdd.js", "/lib/lecture.js", "/lib/facturation.js", "/lib/suivi.js",
  "/vendor/leaflet/leaflet.js", "/vendor/leaflet/leaflet.css", "/vendor/supabase/supabase.js", "/vendor/fonts/fonts.css", "/icone.svg",
];
// Outils de lecture (OCR, PDF, calcul de tournée) : gros fichiers qui changent rarement, gardés à part pour lire hors connexion.
const LECTURE = "itinerez-lecture-v1";
const OUTILS = [
  "/vendor/tesseract/tesseract.min.js", "/vendor/tesseract/worker.min.js", "/vendor/tesseract/core/tesseract-core-lstm.wasm.js",
  "/vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js", "/vendor/tesseract/lang/fra.traineddata",
  "/vendor/pdfjs/pdf.min.js", "/vendor/pdfjs/pdf.worker.min.js", "/vendor/xlsx/xlsx.full.min.js",
  "/lib/optimise.js", "/routage.js", "/pkg/tournee_wasm.js", "/pkg/tournee_wasm_bg.wasm",
];
self.addEventListener("install", (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(COQUILLE))
    // Les outils se téléchargent un par un ; un échec n'empêche pas l'installation (ils seront repris à l'usage).
    .then(() => caches.open(LECTURE)).then((c) => Promise.all(OUTILS.map((u) => c.match(u).then((m) => m || c.add(u).catch(() => {})))))
    .then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== LECTURE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // Outils : depuis l'appareil d'abord (rapide, et marche sans réseau).
  if (OUTILS.includes(u.pathname)) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((m) => m || fetch(e.request).then((r) => {
      if (r.ok && r.type === "basic") { const copie = r.clone(); caches.open(LECTURE).then((c) => c.put(e.request, copie)); }
      return r;
    })));
    return;
  }
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok && r.type === "basic") { const copie = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copie)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
