/* Faux client Supabase pour tester l'interface sans base : données en localStorage,
   partagées entre l'appli admin et l'appli chauffeur (même origine). */
(function () {
  const K = "fake-db";
  const lire = () => JSON.parse(localStorage.getItem(K) || "null") || graine();
  const ecrire = (db) => localStorage.setItem(K, JSON.stringify(db));
  function graine() {
    const e = "e-1";
    const db = {
      entreprises: [{ id: e, nom: "Collecte Démo", code: "DEMO-001", depot_adresse: "Vernou-la-Celle-sur-Seine", depot_lat: 48.3868, depot_lon: 2.8395, vehicule: null }],
      abonnements: [{ entreprise_id: e, offre: "offert", statut: "actif" }],
      membres: [{ entreprise_id: e, user_id: "u-1" }],
      fiches: [], chauffeurs: [], equipiers: [], camions: ["C1", "C2", "C3", "C4"].map((n, i) => ({ id: "k" + i, entreprise_id: e, nom: n, descr: "", immat: "" })),
      dechetteries: [], tournees: [], sessions: [], import_fichiers: [],
    };
    ecrire(db);
    return db;
  }
  const ok = (data) => Promise.resolve({ data, error: null });
  class Q {
    constructor(t) { this.t = t; this.f = []; this.op = "select"; }
    select() { return this; }
    eq(k, v) { this.f.push((r) => r[k] === v); return this; }
    in(k, vs) { this.f.push((r) => vs.includes(r[k])); return this; }
    order() { return this; }
    limit() { return this; }
    upsert(rows) { this.op = "upsert"; this.rows = [].concat(rows); return this; }
    delete() { this.op = "delete"; return this; }
    update(ch) { this.op = "update"; this.ch = ch; return this; }
    insert(rows) { this.op = "insert"; this.rows = [].concat(rows); return this; }
    then(res, rej) {
      const db = lire(); const tab = db[this.t] || (db[this.t] = []);
      let out = null;
      // Comme en production : sur chauffeurs, la modification est limitée à nom, tel et code (pas d'upsert possible).
      if (this.op === "upsert" && this.t === "chauffeurs") return Promise.resolve({ data: null, error: { message: "permission denied for table chauffeurs" } }).then(res, rej);
      if (this.op === "update" && this.t === "chauffeurs" && Object.keys(this.ch).some((k) => !["nom", "tel", "code"].includes(k))) return Promise.resolve({ data: null, error: { message: "permission denied for table chauffeurs" } }).then(res, rej);
      if (this.op === "insert" && this.t === "import_fichiers") this.rows = this.rows.map((r) => ({ id: "if-" + Math.random().toString(36).slice(2), etat: "attente", essais: 0, ...r }));
      if (this.op === "insert") this.rows.forEach((r) => { if (tab.some((x) => x.id === r.id)) throw new Error("doublon"); tab.push({ cree: new Date().toISOString(), ...r }); });
      if (this.op === "select") out = tab.filter((r) => this.f.every((f) => f(r)));
      if (this.op === "upsert") this.rows.forEach((r) => { const i = tab.findIndex((x) => x.id === r.id); if (i >= 0) tab[i] = { ...tab[i], ...r }; else tab.push({ cree: new Date().toISOString(), ...r }); });
      if (this.op === "delete") {
        const del = tab.filter((r) => this.f.every((f) => f(r))).map((r) => r.id);
        db[this.t] = tab.filter((r) => !del.includes(r.id));
        if (this.t === "fiches") db.tournees.forEach((t) => { t.arrets = t.arrets.filter((a) => !del.includes(a)); });
      }
      if (this.op === "update") { out = tab.filter((r) => this.f.every((f) => f(r))); out.forEach((r) => Object.assign(r, this.ch)); }
      ecrire(db);
      return ok(out).then(res, rej);
    }
  }
  const visible = (t) => t.date && (t.envoyee || t.prog);
  const rpc = {
    mon_compte() { const db = lire(), e = db.entreprises[0]; return { entreprise: e, role: "proprietaire", abonnement: db.abonnements[0], acces: true, limite_chauffeurs: 5, limite_camions: 5, membres: 1 }; },
    inviter_admin() { return "INV-TEST1234"; },
    chauffeur_noms({ p_code }) { const db = lire(); return p_code === "DEMO-001" ? db.chauffeurs.map((c) => ({ id: c.id, nom: c.nom })) : []; },
    chauffeur_connexion({ p_chauffeur, p_code }) { const db = lire(), c = db.chauffeurs.find((x) => x.id === p_chauffeur); if (!c || c.code !== p_code) return null; const j = "j-" + c.id; db.sessions.push({ j, c: c.id }); ecrire(db); return j; },
    chauffeur_deconnexion() { return null; },
    chauffeur_tournees({ p_jeton }) {
      const db = lire(), s = db.sessions.find((x) => x.j === p_jeton); if (!s) throw new Error("Session expirée");
      const c = db.chauffeurs.find((x) => x.id === s.c), e = db.entreprises[0];
      return {
        chauffeur: { id: c.id, nom: c.nom }, types: (db.types_intervention || []).map(({ id, nom, couleur, duree, archive, champs }) => ({ id, nom, couleur, duree, archive, champs: (champs || []).filter((c) => c.qui !== "bureau") })), entreprise: { nom: e.nom, depot: { adr: e.depot_adresse, lat: e.depot_lat, lon: e.depot_lon } },
        tournees: db.tournees.filter((t) => t.chauffeur_id === c.id && visible(t)).map((t) => ({
          id: t.id, date: t.date, statuts: t.statuts || {}, etape: t.etape || 0, trace: t.trace, depart: t.depart || "", type: t.type_id || null, parti_le: t.parti_le || null, rentre_le: t.rentre_le || null, km_depart: t.km_depart ?? null, km_retour: t.km_retour ?? null, motifs: t.motifs || {}, remarque: t.remarque || "", saisies: t.saisies || {},
          preuves: Object.fromEntries((db.preuves || []).filter((p) => p.tournee_id === t.id).map((p) => [p.arret, p.prise_le])),
          camion: (db.camions.find((k) => k.id === t.camion_id) || null) && { nom: db.camions.find((k) => k.id === t.camion_id).nom, descr: "", compteur: ((x) => x ? x.km_retour ?? x.km_depart : null)(db.tournees.filter((x) => x.camion_id === t.camion_id && (x.km_depart != null || x.km_retour != null)).sort((a, b) => String(b.rentre_le || b.parti_le).localeCompare(String(a.rentre_le || a.parti_le)))[0]) },
          equipiers: (t.equipiers || []).map((id) => (db.equipiers.find((q) => q.id === id) || {}).nom),
          dech: db.dechetteries.find((d) => d.id === t.dechetterie_id) || null,
          arrets: t.arrets.map((id) => db.fiches.find((f) => f.id === id)).filter(Boolean).map(({ notes, email, donnees, ...f }) => {
            const y = (db.types_intervention || []).find((x) => x.id === f.type_id), ok = new Set(((y && y.champs) || []).filter((c) => c.qui === "voit").map((c) => c.id));
            return { ...f, donnees: Object.fromEntries(Object.entries(donnees || {}).filter(([k]) => ok.has(k))) }; }),
        })),
      };
    },
    // File d'import (comme les fonctions SQL prendre_fichier et fichier_lu).
    prendre_fichier() {
      const db = lire(), f = (db.import_fichiers || []).find((x) => x.etat === "attente"); if (!f) return null;
      f.etat = "lecture"; f.essais = (f.essais || 0) + 1; const t = db.tournees.find((x) => x.id === f.tournee_id);
      if (t) { const l = db.import_fichiers.filter((x) => x.tournee_id === t.id); t.import = { etat: "lecture", fait: l.filter((x) => /fait|erreur/.test(x.etat)).length, total: l.length, etape: "Lecture", maj: new Date().toISOString() }; }
      ecrire(db); window.__lectures = (window.__lectures || 0) + 1; return f;
    },
    fichier_lu({ p_fichier, p_fiches, p_erreur }) {
      const db = lire(), f = db.import_fichiers.find((x) => x.id === p_fichier); if (!f) return null;
      f.etat = p_erreur ? "erreur" : "fait"; const t = db.tournees.find((x) => x.id === f.tournee_id), l = db.import_fichiers.filter((x) => x.tournee_id === f.tournee_id);
      const n = l.filter((x) => /fait|erreur/.test(x.etat)).length;
      if (t) { (p_fiches || []).forEach((id) => { if (!t.arrets.includes(id)) t.arrets.push(id); }); t.import = n >= l.length ? null : { etat: "attente", fait: n, total: l.length, maj: new Date().toISOString() }; }
      if (n >= l.length) db.import_fichiers = db.import_fichiers.filter((x) => x.tournee_id !== f.tournee_id);
      ecrire(db); return { fait: n, total: l.length };
    },
    chauffeur_preuve({ p_jeton, p_tournee, p_arret, p_image, p_prise }) {
      const db = lire(); if (!db.sessions.find((x) => x.j === p_jeton)) throw new Error("Session expirée");
      if (!/^data:image\/jpeg;base64,/.test(p_image) || p_image.length >= 900000) throw new Error("Photo trop lourde ou illisible");
      db.preuves = (db.preuves || []).filter((p) => !(p.tournee_id === p_tournee && p.arret === p_arret));
      db.preuves.push({ id: "pr-" + Math.random().toString(36).slice(2), entreprise_id: "e-1", tournee_id: p_tournee, arret: p_arret, image: p_image, prise_le: p_prise || new Date().toISOString() });
      ecrire(db); return p_prise;
    },
    chauffeur_donnees({ p_jeton, p_tournee, p_fiche, p_donnees }) {
      const db = lire(); if (!db.sessions.find((x) => x.j === p_jeton)) throw new Error("Session expirée");
      const t = db.tournees.find((x) => x.id === p_tournee), f = db.fiches.find((x) => x.id === p_fiche), y = (db.types_intervention || []).find((x) => x.id === (f.type_id || t.type_id));
      const ok = new Set(((y && y.champs) || []).filter((c) => c.qui === "remplit").map((c) => c.id)); t.saisies = t.saisies || {};
      t.saisies[p_fiche] = Object.fromEntries(Object.entries({ ...(t.saisies[p_fiche] || {}), ...Object.fromEntries(Object.entries(p_donnees).filter(([k]) => ok.has(k))) }).filter(([, v]) => v != null));
      ecrire(db); return t.saisies[p_fiche];
    },
    chauffeur_pointer({ p_jeton, p_tournee, p_quoi, p_quand, p_compteur }) {
      const db = lire(); if (!db.sessions.find((x) => x.j === p_jeton)) throw new Error("Session expirée");
      const t = db.tournees.find((x) => x.id === p_tournee); if (!t) throw new Error("Tournée introuvable"); const d = p_quoi === "depart";
      if (p_compteur != null && !d && t.km_depart != null && p_compteur < t.km_depart) throw new Error("Compteur de retour inférieur au départ");
      t[d ? "parti_le" : "rentre_le"] = p_quand || null; const k = d ? "km_depart" : "km_retour"; t[k] = !p_quand ? null : p_compteur ?? t[k] ?? null;
      ecrire(db); return { parti_le: t.parti_le || null, rentre_le: t.rentre_le || null, km_depart: t.km_depart ?? null, km_retour: t.km_retour ?? null };
    },
    chauffeur_remarque({ p_jeton, p_tournee, p_texte }) {
      const db = lire(); if (!db.sessions.find((x) => x.j === p_jeton)) throw new Error("Session expirée");
      const t = db.tournees.find((x) => x.id === p_tournee); t.remarque = String(p_texte || "").trim().slice(0, 2000); ecrire(db); return t.remarque;
    },
    chauffeur_marquer({ p_jeton, p_tournee, p_arret, p_valeur, p_etape, p_motif }) {
      const db = lire(), t = db.tournees.find((x) => x.id === p_tournee); t.statuts = t.statuts || {}; t.motifs = t.motifs || {};
      if (p_arret) { if (p_valeur) t.statuts[p_arret] = p_valeur; else delete t.statuts[p_arret]; if (p_valeur === "saute" && p_motif) t.motifs[p_arret] = p_motif; else delete t.motifs[p_arret]; }
      if (p_etape != null) t.etape = p_etape; ecrire(db); return t.statuts;
    },
  };
  window.supabase = {
    createClient() {
      return {
        auth: {
          getSession: () => ok({ session: { user: { email: "bureau@exemple.fr" } } }),
          signOut: () => ok(null), onAuthStateChange() {},
          signInWithPassword: () => ok({}), signUp: () => ok({ session: null }),
        },
        from: (t) => new Q(t),
        storage: { from: () => ({
          upload: async (chemin, blob) => { window.__stock = window.__stock || {}; window.__stock[chemin] = blob; window.__envois = (window.__envois || 0) + 1; return { data: { path: chemin }, error: null }; },
          download: async (chemin) => { const b = (window.__stock || {})[chemin]; return b ? { data: b, error: null } : { data: null, error: { message: "introuvable" } }; },
          remove: async (cs) => { cs.forEach((c) => delete (window.__stock || {})[c]); return { data: null, error: null }; },
        }) },
        functions: { invoke: (n, { body }) => { window.__fonctions = (window.__fonctions || []).concat([{ n, ...body }]); return ok({ ok: true }); } },
        rpc: (n, a) => { try { return ok(rpc[n](a || {})); } catch (e) { return Promise.resolve({ data: null, error: { message: e.message } }); } },
      };
    },
  };
})();
