// node tests/test_optimise.mjs : ordre de passage sans réseau (vol d'oiseau), fin à la déchetterie.
import assert from "node:assert/strict";
import { ordonner, matricePourSolveur, encoder, decoder, tracer } from "../app/lib/optimise.js";

const depot = { lat: 48.0, lon: 2.0 };
// Points alignés vers l'est ; la déchetterie est tout au bout.
const arrets = [3, 1, 4, 2].map((k) => ({ id: "p" + k, lat: 48.0, lon: 2.0 + k * 0.05 }));
const fin = { id: "dech", lat: 48.0, lon: 2.3 };
const sansFin = await ordonner({ depot, arrets, reseau: false });
assert.equal(sansFin.ordre.length, 4);
const avecFin = await ordonner({ depot, arrets, fin, reseau: false });
assert.deepEqual(avecFin.ordre, ["p1", "p2", "p3", "p4"], "aller vers la déchetterie sans demi-tour");
// Déchetterie près du dépôt : on part au bout et on revient vers elle.
const fin2 = { id: "dech", lat: 48.0, lon: 2.01 };
const r2 = await ordonner({ depot, arrets, fin: fin2, reseau: false });
assert.equal(r2.ordre.at(-1), "p1", "le dernier client est le plus proche de la déchetterie");
// Sans position : gardé à la fin.
const r3 = await ordonner({ depot, arrets: [...arrets, { id: "x", lat: null, lon: null }], reseau: false });
assert.equal(r3.ordre.at(-1), "x");
// Matrice : la colonne dépôt passe par la fin.
const m = { ids: ["depot", "a", "FIN"], distances: [[0, 1, 5], [1, 0, 2], [5, 2, 0]], durees: [[0, 1, 5], [1, 0, 2], [5, 2, 0]] };
assert.deepEqual(matricePourSolveur(m, "FIN").distances, [[0, 1], [7, 0]]);
// Polyligne.
const g = [[48.38683, 2.83951], [48.39, 2.8]];
assert.deepEqual(decoder(encoder(g)), g);
const legs = await tracer({ seq: [depot, ...arrets, depot], reseau: false });
assert.equal(legs.length, 5);
assert.ok(legs.every((l) => l.km > 0 && !l.route));
console.log("optimise : OK");
