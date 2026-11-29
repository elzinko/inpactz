// Ordre de passage d'une tournée et tracé routier réel.
// - Ordre : moteur Rust (vrp-pragmatic) compilé en WebAssembly, sur la matrice des
//   distances routières du véhicule (Valhalla, OpenStreetMap). Aucun LLM.
// - Fin à la déchetterie : la tournée part du dépôt, passe chez tous les clients,
//   finit à la déchetterie puis rentre. On résout un circuit fermé dont le coût
//   « retour au dépôt » depuis un client i vaut i → déchetterie → dépôt : le meilleur
//   circuit de ce problème est le meilleur trajet qui finit par la déchetterie.
// - Sans réseau ou si le serveur de routage refuse : distances à vol d'oiseau × 1,3.
import * as routage from "../routage.js";

let moteurPret = null;
async function moteur() {
  if (!moteurPret) {
    moteurPret = (async () => {
      const m = await import("../pkg/tournee_wasm.js");
      const url = new URL("../pkg/tournee_wasm_bg.wasm", import.meta.url);
      if (typeof window === "undefined") {
        const { readFile } = await import("node:fs/promises");
        await m.default({ module_or_path: await readFile(url) });
      } else await m.default({ module_or_path: url });
      return m;
    })();
  }
  return moteurPret;
}

export const cle = (p) => (+p.lat).toFixed(5) + "," + (+p.lon).toFixed(5);

function hav(a, b) {
  const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
}
/** km estimés par la route (vol d'oiseau × 1,3) et minutes à 38 km/h. */
export const estimation = (a, b) => { const km = hav(a, b) * 1.3; return { km, min: (km / 38) * 60 }; };

/** Encode [[lat, lon], …] en polyligne (précision 5) pour un stockage compact. */
export function encoder(pts) {
  let out = "", la = 0, lo = 0;
  const e = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 0x20) { out += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } out += String.fromCharCode(v + 63); };
  for (const [a, b] of pts) { const A = Math.round(a * 1e5), B = Math.round(b * 1e5); e(A - la); e(B - lo); la = A; lo = B; }
  return out;
}
export function decoder(s) { return routage.decoder(s, 5); }

const cacheMatrices = new Map();
async function matriceRoutiere(serveur, vehicule, lieux) {
  const k = routage.cleMatrice(serveur, vehicule, lieux);
  if (!cacheMatrices.has(k)) cacheMatrices.set(k, routage.matrice(serveur, vehicule, lieux).catch((e) => { cacheMatrices.delete(k); throw e; }));
  return cacheMatrices.get(k);
}

function matriceEstimee(lieux) {
  return {
    ids: lieux.map((l) => l.id),
    distances: lieux.map((a) => lieux.map((b) => estimation(a, b).km * 1000)),
    durees: lieux.map((a) => lieux.map((b) => estimation(a, b).min * 60)),
  };
}

/** Matrice à donner au solveur : la colonne « dépôt » passe par la déchetterie. */
export function matricePourSolveur(m, finId) {
  const ids = m.ids.filter((x) => x !== finId);
  const ix = (id) => m.ids.indexOf(id);
  const D = ix("depot"), F = finId ? ix(finId) : -1;
  const val = (tab, a, b) => {
    const i = ix(a), j = ix(b);
    if (F >= 0 && j === D && i !== D) {
      const x = tab[i][F], y = tab[F][D];
      return x == null || y == null ? null : x + y;
    }
    return tab[i][j];
  };
  return { ids, distances: ids.map((a) => ids.map((b) => val(m.distances, a, b))), durees: ids.map((a) => ids.map((b) => val(m.durees, a, b))) };
}

/**
 * depot {lat, lon} ; arrets [{id, lat, lon}] ; fin {id, lat, lon} | null.
 * Renvoie { ordre: [ids], routier: bool, alerte: "" }.
 */
export async function ordonner({ depot, arrets, fin = null, vehicule = routage.VEHICULE_DEFAUT, serveur = "", reseau = true }) {
  const places = arrets.filter((a) => a.lat != null && a.lon != null);
  const sans = arrets.filter((a) => a.lat == null || a.lon == null).map((a) => a.id);
  if (places.length <= 1) return { ordre: [...places.map((p) => p.id), ...sans], routier: false, alerte: "" };
  const lieux = [{ id: "depot", lat: depot.lat, lon: depot.lon }, ...places.map((p) => ({ id: p.id, lat: p.lat, lon: p.lon }))];
  if (fin) lieux.push({ id: "FIN", lat: fin.lat, lon: fin.lon });
  let m = null, routier = false, alerte = "";
  if (reseau) {
    try { m = await matriceRoutiere(serveur, vehicule, lieux); routier = true; }
    catch (e) { alerte = "Distances routières indisponibles (" + e.message + ") : ordre calculé à vol d'oiseau."; }
  }
  if (!m) m = matriceEstimee(lieux);
  const ms = matricePourSolveur(m, fin ? "FIN" : null);
  const mot = await moteur();
  const n = places.length;
  const generations = n > 150 ? 200 : n > 60 ? 400 : 800;
  const t = JSON.parse(mot.calculer(JSON.stringify({ adresse: "", lat: depot.lat, lon: depot.lon }), JSON.stringify(places.map((p) => ({ id: p.id, lat: p.lat, lon: p.lon }))), "", generations, JSON.stringify(ms)));
  return { ordre: [...t.arrets.map((a) => a.id), ...sans], routier, alerte };
}

/**
 * Tracé routier de la séquence [dépôt, …arrêts, (déchetterie), dépôt].
 * Renvoie [{a, b, km, min, g, route}] (g : polyligne encodée), ou des estimations hors réseau.
 */
export async function tracer({ seq, vehicule = routage.VEHICULE_DEFAUT, serveur = "", reseau = true }) {
  const pts = seq.filter((p) => p.lat != null && p.lon != null);
  if (pts.length < 2) return [];
  let legs = null;
  if (reseau) { try { legs = await routage.trace(serveur, vehicule, pts); } catch (e) { legs = null; } }
  return pts.slice(0, -1).map((a, i) => {
    const b = pts[i + 1], l = legs && legs[i], est = estimation(a, b);
    const route = !!(l && l.route);
    return { a: cle(a), b: cle(b), km: route ? l.km : est.km, min: route ? l.min : est.min, g: encoder(route ? l.shape : [[a.lat, a.lon], [b.lat, b.lon]]), route };
  });
}
