// node tests/test_lecture.cjs : lecture d'une fiche (texte OCR ou PDF) et import Excel.
const assert = require("node:assert/strict");
global.aPos = (p) => p && p.lat != null;
const L = require("../app/lib/lecture.js");

let f = L.ficheDepuisTexte(`FICHE CLIENT
Nom : MARTIN   Prénom : Claire
12 rue Grande
77430 Champagne-sur-Seine
Tél : 06 12 34 56 78
claire.martin@exemple.fr
Infos : Digicode 4512B, bac dans la cour`);
assert.equal(f.nom, "Martin"); assert.equal(f.prenom, "Claire");
assert.equal(f.tel, "06 12 34 56 78"); assert.equal(f.email, "claire.martin@exemple.fr");
assert.equal(f.adr, "12 rue Grande"); assert.equal(f.cp, "77430"); assert.equal(f.ville, "Champagne-sur-Seine");
assert.equal(f.infos, "Digicode 4512B, bac dans la cour");

f = L.ficheDepuisTexte(`Mme Nadia LEFEVRE\n8 allée des Tilleuls, 77250 Moret-Loing-et-Orvanne\nPortable +33 6 00 00 00 03`);
assert.equal(f.nom, "Lefevre"); assert.equal(f.prenom, "Nadia"); assert.equal(f.tel, "06 00 00 00 03");
assert.equal(f.adr, "8 allée des Tilleuls"); assert.equal(f.cp, "77250");

assert.equal(L.colonneDevinee("Tél portable"), "tel");
assert.equal(L.colonneDevinee("CP"), "cp");
assert.equal(L.colonneDevinee("Prénom"), "prenom");
assert.equal(L.colonneDevinee("NOM"), "nom");
assert.equal(L.colonneDevinee("Commentaire"), "infos");
const tab = { tete: ["NOM", "Prénom", "Tél", "Adresse"], corps: [["Blanc", "Hugo", "0600000014", "6 avenue Paul Doumer 77590 Bois-le-Roi"], ["", "", "", ""]] };
const r = L.lignesVersFiches(tab, ["nom", "prenom", "tel", "adr"]);
assert.equal(r.length, 1); assert.equal(r[0].tel, "06 00 00 00 14"); assert.equal(r[0].cp, "77590"); assert.equal(r[0].adr, "6 avenue Paul Doumer");
assert.equal(L.cleTel("+33 6 00 00 00 14"), "0600000014");
console.log("lecture : OK");
