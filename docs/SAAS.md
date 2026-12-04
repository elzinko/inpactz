# Itinerez en SaaS

Service web multi-entreprises, sans appli native : un site vitrine, un espace bureau et une appli chauffeur, installables sur le téléphone (PWA).

| Adresse | Rôle |
|---|---|
| `/` | Site vitrine, offre à 9,90 € par mois |
| `/connexion.html` | Connexion, création de compte, mot de passe oublié (bureau) |
| `/admin/` | Espace bureau : planning, tournées, fiches, import, équipe et camions, déchetteries, compte |
| `/chauffeur/` | Appli chauffeur : code entreprise, nom, code à 4 chiffres, ses tournées seulement |
| `/outil.html` | Ancien outil autonome (une tournée, sans compte), gardé tel quel |

## Briques (toutes open source, aucune clé API payante)

| Besoin | Outil |
|---|---|
| Comptes, base de données, règles d'accès | [Supabase](https://supabase.com) (Postgres + Auth), clé publique uniquement dans le navigateur |
| Ordre de passage | moteur Rust `vrp-pragmatic` compilé en WebAssembly (`app/pkg`), sur l'appareil |
| Distances et tracés routiers | [Valhalla](https://valhalla.github.io/valhalla/) (OpenStreetMap), gabarit du camion |
| Carte | [Leaflet](https://leafletjs.com) + fond OpenStreetMap |
| Adresses → GPS | Base Adresse Nationale |
| Photos et PDF | Tesseract.js et pdf.js, sur l'appareil |
| Excel | SheetJS (`xlsx`) |

Fin de tournée à la déchetterie : le solveur résout un circuit fermé dont le coût du retour au dépôt depuis un client passe par la déchetterie, ce qui donne le meilleur trajet dépôt → clients → déchetterie → dépôt (`app/lib/optimise.js`).

## Sécurité

- Chaque table porte `entreprise_id`. Les règles RLS ne laissent un administrateur lire que son entreprise, et écrire seulement si l'accès est actif (essai, abonnement ou accès offert).
- Les chauffeurs n'ont pas de compte Supabase. Ils passent par les fonctions `chauffeur_*` (jeton de session haché en base, blocage 15 min après 5 codes faux), qui ne renvoient ni les notes internes ni les e-mails des clients.
- L'abonnement n'est modifiable que par le serveur (fonction `activer_abonnement`, clé service).

## Mise en route

1. Appliquer `supabase/migrations/*.sql` dans l'ordre.
2. Dans Supabase, Authentication → URL Configuration : *Site URL* = l'adresse du site (ex. `https://inpactz.vercel.app`), et ajouter `https://inpactz.vercel.app/**` aux *Redirect URLs* (liens de confirmation et de mot de passe oublié).
3. Renseigner `supabaseUrl` et `supabaseCle` (clé *publishable* ou *anon*) dans `app/lib/config.js`.
4. Déployer `app/` (Vercel : `scripts/deploy-vercel.sh --prod`).

Offrir l'accès à un client (sans abonnement) : rien dans le dépôt, tout se fait en base avec la clé service ou le SQL Editor.

```sql
-- 1. L'entreprise, son accès offert et ses camions.
with e as (insert into entreprises (nom, code, depot_adresse) values ('Nom du client', 'CODE-CLIENT', 'Adresse du dépôt') returning id),
     a as (insert into abonnements (entreprise_id, offre, statut) select id, 'offert', 'actif' from e)
insert into camions (entreprise_id, nom) select id, n from e, unnest(array['Camion 1', 'Camion 2']) n;
-- 2. Un code d'accès à usage unique pour le responsable, à lui transmettre à part.
insert into codes_acces (code, entreprise_id, role, expire_le)
select 'CODE-ALEATOIRE', id, 'proprietaire', now() + interval '60 days' from entreprises where code = 'CODE-CLIENT';
```

Le responsable crée son compte puis choisit « J'ai un code d'accès ». La position du dépôt se corrige dans l'onglet Compte.

## Paiement : Stripe

Choix de Thomas : Stripe Billing (carte et prélèvement SEPA). L'appli ne dépend pas de Stripe pour autant : `app/lib/facturation.js` ouvre une page de paiement hébergée en y passant l'identifiant de l'entreprise, avec des adaptateurs Stripe, Paddle, Polar ou générique. Tant que `CONFIG.paiement.lienAbonnement` est vide, le bouton « S'abonner » affiche que le paiement en ligne arrive bientôt.

Pour l'activer :
1. Dans Stripe : produit « Itinerez », prix récurrent 9,90 € par mois, puis un **Payment Link** pour ce prix (moyens de paiement : carte, prélèvement SEPA). Activer le **portail client**.
2. Dans `app/lib/config.js` : `paiement.lienAbonnement` = l'adresse du Payment Link, `paiement.lienGestion` = l'adresse de connexion au portail client.
3. Déployer le webhook `supabase/functions/stripe-webhook` (secrets `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET`), et l'ajouter dans Stripe avec les événements `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`.
4. Déployer la fonction `supabase/functions/compte` (`--no-verify-jwt`, même secret `STRIPE_SECRET_KEY`). Dans le portail client Stripe, autoriser la résiliation « à la fin de la période » et l'historique des factures.

Le Payment Link reçoit `client_reference_id` = l'entreprise ; le webhook le recopie dans les métadonnées de l'abonnement Stripe puis appelle `activer_abonnement` (clé service). Abonnement actif → accès ouvert ; impayé → données en lecture seule ; résilié → accès jusqu'à la fin de la période payée.

## Résiliation

Onglet **Compte** de l'espace bureau, sans passer par un e-mail ni un formulaire :
- **Résilier l'abonnement** (deux touches) : la fonction `compte` passe l'abonnement Stripe en `cancel_at_period_end`. L'accès reste complet jusqu'à la fin du mois payé, puis passe en lecture seule.
- **Reprendre l'abonnement** tant que la période n'est pas finie.
- **Paiement et factures** : portail client Stripe ouvert directement sur le bon client (pas de lien générique).
- Si la fonction n'est pas déployée, le bouton retombe sur `CONFIG.paiement.lienGestion`.

## RGPD

- **Rôles** : responsable de traitement pour les comptes, l'abonnement et la mesure d'audience ; **sous-traitant** pour les fiches clients, chauffeurs et équipiers (clause article 28 dans `cgv.html#sous-traitance`).
- **Droits dans l'appli** (onglet Compte) : export complet Excel et JSON (accès, portabilité), suppression de l'entreprise par le propriétaire (arrête l'abonnement Stripe tout de suite, efface toutes les données en cascade puis le compte), suppression de son propre compte par un administrateur, choix des cookies.
- **Limite de chauffeurs** (`0006_limite_chauffeurs.sql`) : 5 chauffeurs au plus par entreprise (`limite_chauffeurs()`, déclencheur `chauffeur_limite`) ; au-delà, seuls les 5 premiers créés peuvent se connecter (`chauffeur_actif()`). Même règle pour les camions (`0007_limite_camions.sql` : `limite_camions()`, déclencheur `camion_limite`, 5 au plus). Les valeurs ne sont pas dans le code (`0008_limites_reglables.sql`) : défaut dans la table `reglages` (`max_chauffeurs`, `max_camions`), exception possible par entreprise (colonnes `entreprises.max_chauffeurs` / `max_camions`, vides = défaut). Se modifient dans Supabase › Table Editor, sans redéploiement ; l'appli lit la limite via `mon_compte()`. Pas de formule gratuite : essai de 14 jours puis abonnement (accès offert possible).
- **Conservation** (`0004_rgpd.sql`, `purger_donnees()` chaque nuit par pg_cron) : entreprise sans accès depuis 6 mois effacée (jamais un accès offert), compte orphelin inactif depuis 6 mois effacé, sessions chauffeur et invitations expirées effacées. Les factures restent chez Stripe (10 ans).
- **Minimisation** : notes internes et e-mails des clients jamais envoyés aux chauffeurs ; seules les positions partent vers le routage ; documents lus dans le navigateur.
- **Sans tiers inutile** : polices auto-hébergées (`app/vendor/fonts`), plus d'appel à Google Fonts.
- **Pages** : `confidentialite.html` (finalités, bases légales, sous-traitants et lieux, durées, cookies, droits), `cgv.html` (résiliation, fin d'accès, sous-traitance), `mentions.html`.
- Reste à remplir par l'éditeur : raison sociale, SIREN, adresse, e-mail de contact (champs surlignés).

## Suivi (PostHog)

- Projet PostHog existant (organisation Muti, serveurs UE) ; les événements portent `app = itinerez` et `espace = site | bureau | chauffeur` pour les séparer. Clé publique dans `CONFIG.posthog`.
- `app/lib/suivi.js` : **rien n'est chargé avant l'accord** (bandeau Accepter / Refuser, choix gardé 6 mois, lien « Cookies » pour changer d'avis ; refuser efface les traces `ph_`).
- Réglages : aucun texte de page ni attribut capturé (`mask_all_text`, `mask_all_element_attributes`), pas d'enregistrement de session, URL sans paramètres ni ancre (les liens de connexion y portent des jetons), identifiant technique Supabase au lieu de l'e-mail, IP anonymisées côté projet, erreurs JavaScript capturées.
- Événements métier : `inscription`, `connexion_bureau`, `entreprise_creee`, `import_documents`, `import_excel`, `tournee_enregistree`, `tournee_envoyee`, `abonnement_clic`, `abonnement_resilie`, `abonnement_repris`, `donnees_exportees`, `entreprise_supprimee`, `chauffeur_connexion`, `arret_marque`.

## Tests

```bash
node tests/test_optimise.mjs          # ordre de passage, fin à la déchetterie
node tests/test_lecture.cjs           # lecture des fiches et import Excel
tests/sql/run.sh                      # migrations, règles d'accès et purge RGPD sur un Postgres local
node tests/e2e/parcours.cjs           # parcours complet bureau + chauffeur, export, suppression, bandeau cookies (Chromium, base simulée)
```
- **Gabarit par camion** (`0009_gabarit_camion.sql`) : colonne `camions.vehicule` (type, hauteur, largeur, longueur, poids), réglée dans la fiche du camion ; l'itinéraire d'une tournée utilise le gabarit de son camion (à défaut, l'ancien gabarit du compte).
- **Déchetteries** : import d'un tableau (Excel/CSV) depuis l'onglet Déchetteries, ou choix sur la carte parmi les déchetteries OpenStreetMap (Overpass, `amenity=recycling` + `recycling_type=centre`) autour du dépôt, sans clé.
- **Saisie aidée des adresses** : `<input data-adr>` propose des adresses (API Adresse / Géoplateforme, sans clé) pour le dépôt, les fiches et les déchetteries.
- **Horaires des déchetteries** : saisis jour par jour (deux créneaux), stockés dans `dechetteries.horaires` au format OpenStreetMap `opening_hours` (ex. `Mo-Fr 09:00-12:00,14:00-18:00; Sa 09:00-12:00`). Un texte libre non reconnu reste affiché tel quel. L'éditeur de tournée signale une déchetterie fermée le jour choisi et en propose une ouverte.
- **Recherche d'un lieu par son nom** (fiche déchetterie) : Photon (photon.komoot.io, données OpenStreetMap, sans clé).

## Import d'une tournée depuis des photos ou PDF

Dans l'écran d'une tournée, « Photo ou PDF » accepte plusieurs fichiers. La tournée est enregistrée en base dès le début
(colonne `tournees.import`, migration 0010) avec un état `{etat:"en_cours",fait,total,etape,maj}` mis à jour après chaque fichier :
les autres ordinateurs la voient « Import en cours 3/8 » (rafraîchissement toutes les 5 s tant qu'un import tourne). Sans nouvelle
depuis 5 min, elle apparaît « Import interrompu ». Chaque fiche lue est enregistrée directement (même incomplète, nommée « À compléter »),
une fiche connue (même téléphone) est réutilisée. Sans la colonne, la tournée s'enregistre quand même, sans état d'import.

### Import en deux temps (migration 0011)

Le téléphone n'a plus besoin de rester ouvert pendant la lecture. Il envoie les photos (redimensionnées à 2 600 px, JPEG)
dans le stockage privé `imports/<entreprise>/<tournée>/…` et ajoute une ligne par fichier dans `import_fichiers`.
Tout Itinerez ouvert de l'entreprise (toutes les 30 s, et au retour sur la page) réserve un fichier avec `prendre_fichier`
(un seul lecteur à la fois, repris après 3 min si le lecteur s'arrête, 3 essais au plus), le lit dans le navigateur,
enregistre les fiches et appelle `fichier_lu`, qui ajoute les fiches à la tournée et met à jour `tournees.import`.
Le fichier est supprimé du stockage une fois lu. La lecture ne se fait pas côté serveur : les fonctions Supabase
sont limitées à 2 s de calcul, trop peu pour l'OCR d'une photo. Pendant l'envoi et la lecture, l'écran reste allumé (Wake Lock).
Sans la migration 0011, l'import se fait entièrement sur l'appareil, comme avant.

### Hors connexion

L'espace bureau garde les dernières données chargées sur l'appareil (`localStorage` « itz-cache ») et s'ouvre sans réseau.
Sans réseau, l'import d'une tournée lit les photos sur l'appareil (outils OCR, PDF et calcul de tournée mis en cache par le
service worker, cache « itinerez-lecture-v1 » à renommer si ces fichiers changent). Fiches et tournées enregistrées attendent dans
« itz-attente » et partent au retour du réseau (`synchroniser`, à l'événement `online`, au chargement et toutes les 30 s) : les
adresses sont placées sur la carte à ce moment-là. Avec du réseau, les photos passent par la file partagée (migration 0011) ;
si le réseau tombe pendant l'envoi, les fichiers restants sont lus sur l'appareil. Les autres modifications (chauffeurs, camions,
suppressions…) demandent le réseau.

## Types d'intervention, horaires, photos de preuve, bilan (migration 0012)

- **Types d'intervention** (Compte > Types d'intervention) : nom, couleur, durée sur place, champs propres au type. Un type archivé n'est plus proposé mais reste sur les fiches et tournées existantes. Chaque champ a une nature (texte, texte long, nombre avec unité, date, heure, case, choix, plusieurs choix, téléphone, e-mail) et un « qui » : `bureau` (jamais envoyé au chauffeur), `voit` (montré au chauffeur), `remplit` (saisi par le chauffeur sur place, fonction `chauffeur_donnees`, qui n'accepte que ces champs). Valeurs dans `fiches.donnees` (jsonb).
- **Lecture des photos** : les champs `bureau` et `voit` sont remplis d'après leur intitulé (ou les « autres intitulés » de l'éditeur). Les champs `remplit` et les cases ne sont pas lus (manuscrits, peu fiables). Une fiche déjà connue (même téléphone) est complétée.
- **Heure de départ** (`tournees.depart`) : heure de passage prévue à chaque étape (trajets + durée sur place du type, 15 min à la déchetterie), alerte si la déchetterie est fermée à l'heure d'arrivée prévue (éditeur et Planning).
- **Ordre des étapes** : glisser-déposer par la poignée ⠿ (souris et doigt), flèches, bouton « Remettre en ordre » qui relance le calcul.
- **Photos de preuve** : prises par le chauffeur à une étape, réduites (≤ 1280 px, JPEG) et horodatées sur l'image, envoyées par `chauffeur_preuve` (table `preuves`, une par arrêt). Hors réseau, elles attendent sur le téléphone.
- **Bilan** (menu Bilan) : par mois, tournées, arrêts faits, km, temps, CO2 estimé (0,27 kg/km utilitaire, 0,75 kg/km porteur), km économisés par l'ordre calculé (`tournees.gain_km`, comparé à l'ordre de saisie, à vol d'oiseau), photos, totaux des champs « nombre » par type ; export CSV.
- Script à passer dans Supabase : `types_photos_bilan.sql` (= migration 0012 + types du client test, `supabase/client_test_types.sql`). Tant qu'il n'est pas passé, l'appli fonctionne sans ces nouveautés (colonnes absentes retirées à l'enregistrement).

### Tournées types (colonne `tournees.modele`, migration 0012)

Une tournée type est une ligne de `tournees` dont `modele` porte le nom (jamais datée, jamais envoyée : le chauffeur ne la voit pas).
Elle se crée depuis une tournée (« En faire une tournée type ») ou depuis la carte « Tournées types » de la page Tournées.
« Lancer » ouvre une tournée neuve avec les mêmes clients, ordre, camion, équipe, déchetterie, type et heure de départ ; depuis le Planning, elle est déjà datée du jour affiché.
Sur une fiche, le type se choisit en un clic ; dans l'éditeur de tournée, les clients se filtrent par type et « Ajouter les N clients affichés » les coche tous.

### Heures réelles et bilan par période (colonnes `tournees.parti_le`, `rentre_le`, migration 0012)

Le chauffeur pointe « Je pars » (noté tout seul à la 1re étape traitée s'il l'oublie) et « Je suis rentré » à la fin du parcours, via `chauffeur_pointer` (heure du téléphone, jamais dans le futur, au plus 2 jours en arrière ; hors réseau, le pointage attend dans `ch-pointages`).
Le bilan se lit par mois ou par semaine, par chauffeur, par camion et par type : le temps d'une tournée est réel quand départ et retour sont pointés, sinon estimé d'après l'itinéraire. Les kilomètres restent ceux de l'itinéraire calculé (pas de suivi GPS).

### Compteur du camion et étapes sautées (colonnes `tournees.km_depart`, `km_retour`, `motifs`, migration 0012)

Le chauffeur relève le compteur au départ (le dernier compteur connu du camion est proposé) et au retour ; celui du retour ne peut pas être inférieur à celui du départ (vérifié sur le téléphone et dans `chauffeur_pointer`). Le bilan prend ces kilomètres quand ils existent.
« Je n'y vais pas » marque l'étape `saute` (motif facultatif dans `motifs`, via `chauffeur_marquer(..., p_motif)`), passe à l'étape suivante non traitée et retire ses kilomètres et son temps de l'estimation (`seqFaite`). Toucher « Fait » ou « Pas fait » ensuite la reprend.

### Fiche de synthèse (colonne `tournees.remarque`, migration 0012)

Chaque champ « nombre » d'un type peut être rangé dans une catégorie (ex. Incinérables, Gravats et inertes, Végétaux, Métaux) : la fiche de synthèse additionne ces champs sur les arrêts faits, par catégorie, et les autres champs « nombre » remplis par le chauffeur (ex. montants encaissés). Le chauffeur la montre à la déchetterie et y écrit une remarque (`chauffeur_remarque`) ; le bureau en a une version imprimable (détail des interventions, horaires, km, équipe, étapes pas faites ou sautées avec motif).
Le compteur proposé au départ est le dernier relevé du camion ; un relevé plus bas est accepté après confirmation, et le compteur de départ peut être corrigé tant que le retour n'est pas pointé.

### Saisies par passage et déchets par client (migration 0013)

Les champs « remplit » (volumes, paiement…) sont gardés dans la tournée (`tournees.saisies` : `{fiche: {champ: valeur}}`), plus sur la fiche : chaque passage garde ses valeurs, visibles dans l'historique de la fiche et corrigeables au bureau (bouton des saisies sur chaque étape d'une tournée envoyée). La fiche ne garde que les champs du bureau et ceux montrés au chauffeur.
« Volumes de déchets » dans l'éditeur de type ajoute un champ m³ par catégorie. Le Bilan liste les fiches d'intervention de la période, par type : export Excel avec en-têtes (une ligne par intervention : date, équipe, client, chaque champ du type, statut, photo, remarque) et version imprimable (une page par fiche, PDF possible), pour les renvoyer au syndicat de collecte.
