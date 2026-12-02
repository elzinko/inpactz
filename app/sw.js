// Garde les applis disponibles hors connexion (dernière version vue).
// Réseau d'abord, cache en secours. La base (Supabase), la carte et le routage restent en ligne.
const CACHE = "itinerez-v26";
const COQUILLE = [
  "/chauffeur/", "/chauffeur/index.html", "/chauffeur/chauffeur.js", "/chauffeur/chauffeur.css", "/chauffeur/manifest.webmanifest",
  "/admin/", "/admin/index.html", "/admin/admin.js", "/admin/compte.js", "/admin/dechetteries.js", "/admin/imports.js", "/admin/admin.css", "/admin/manifest.webmanifest",
  "/lib/config.js", "/lib/commun.js", "/lib/commun.css", "/lib/bdd.js", "/lib/lecture.js", "/lib/facturation.js", "/lib/suivi.js",
  "/vendor/leaflet/leaflet.js", "/vendor/leaflet/leaflet.css", "/vendor/supabase/supabase.js", "/vendor/fonts/fonts.css", "/icone.svg",
];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(COQUILLE)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok && r.type === "basic") { const copie = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copie)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
