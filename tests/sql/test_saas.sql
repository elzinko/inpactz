\set ON_ERROR_STOP 1
create function public.essai(q text) returns text language plpgsql as $$
begin execute q; return 'ok'; exception when others then return sqlstate; end $$;
grant execute on function public.essai to anon, authenticated;
-- Deux entreprises, deux admins : chacun ne voit que ses données.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-00000000000c');
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', false);
select creer_entreprise('Collecte Alpha', '1 rue A', 48.4, 2.8) as ea \gset
insert into fiches (entreprise_id, nom, adr, infos, notes, lat, lon) values (:'ea', 'Martin', '12 rue Grande', 'Digicode 12', 'SECRET', 48.39, 2.80) returning id as f1 \gset
insert into fiches (entreprise_id, nom, adr, lat, lon) values (:'ea', 'Dubois', '3 quai', 48.38, 2.81) returning id as f2 \gset
insert into chauffeurs (entreprise_id, nom, code) values (:'ea', 'Karim', '1234') returning id as c1 \gset
insert into tournees (entreprise_id, date, chauffeur_id, arrets) values (:'ea', current_date, :'c1', array[:'f1', :'f2']::uuid[]) returning id as t1 \gset
insert into tournees (entreprise_id, date, chauffeur_id, arrets, prog) values (:'ea', current_date + 5, :'c1', array[:'f1']::uuid[], 'veille') returning id as t2 \gset
select (mon_compte()->>'acces')::boolean as acces_essai \gset
\if :acces_essai \else \echo 'ÉCHEC essai inactif' \quit \endif

select set_config('test.uid', '00000000-0000-0000-0000-00000000000b', false);
select creer_entreprise('Beta') as eb \gset
select count(*) as vus from fiches \gset
\if :vus \echo 'ÉCHEC : B voit les fiches de A' \quit \endif
select essai(format('insert into fiches (entreprise_id, nom) values (%L, ''intrus'')', :'ea')) <> 'ok' as ok_isol \gset
\if :ok_isol \else \echo 'ÉCHEC : B a écrit chez A' \quit \endif
-- B ne peut pas se donner l'accès offert.
select essai('update abonnements set offre = ''offert''') <> 'ok' as ok_abo \gset
\if :ok_abo \else \echo 'ÉCHEC : abonnement modifiable' \quit \endif
select essai('select creer_entreprise(''Deuxième'')') <> 'ok' as ok_une_ent \gset
\if :ok_une_ent \else \echo 'ÉCHEC : deux entreprises' \quit \endif

-- Abonnement expiré : lecture oui, écriture non.
reset role;
update abonnements set fin_essai = now() - interval '1 day' where entreprise_id = :'eb';
set role authenticated;
select essai(format('insert into camions (entreprise_id, nom) values (%L, ''X'')', :'eb')) <> 'ok' as ok_expire \gset
\if :ok_expire \else \echo 'ÉCHEC : écriture sans abonnement' \quit \endif
select count(*) = 0 as ok_lecture_expire from fiches \gset

-- Essai en cours (A) : 5 chauffeurs au plus.
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', false);
insert into chauffeurs (entreprise_id, nom, code) select :'ea', 'Ch' || i, '2000' from generate_series(2, 5) i;
select essai(format('insert into chauffeurs (entreprise_id, nom, code) values (%L, ''Six'', ''6666'')', :'ea')) = 'P0001' as ok_ch6 \gset
\if :ok_ch6 \else \echo 'ÉCHEC : sixième chauffeur accepté' \quit \endif
select (mon_compte()->>'limite_chauffeurs')::int = 5 as ok_limite \gset
\if :ok_limite \else \echo 'ÉCHEC limite dans mon_compte' \quit \endif
-- 5 camions au plus.
insert into camions (entreprise_id, nom) select :'ea', 'Cam' || i from generate_series(1, 5 - (select count(*) from camions where entreprise_id = :'ea')::int) i;
select essai(format('insert into camions (entreprise_id, nom) values (%L, ''Six'')', :'ea')) = 'P0001' as ok_cam6 \gset
\if :ok_cam6 \else \echo 'ÉCHEC : sixième camion accepté' \quit \endif
select (mon_compte()->>'limite_camions')::int = 5 and (select count(*) from camions where entreprise_id = :'ea') = 5 as ok_limite_cam \gset
\if :ok_limite_cam \else \echo 'ÉCHEC limite camions' \quit \endif
-- Limites réglables sans code : réglage général, puis exception pour une entreprise.
reset role;
update reglages set valeur = 6 where cle = 'max_camions';
set role authenticated;
select essai(format('insert into camions (entreprise_id, nom) values (%L, ''Six'')', :'ea')) = 'ok' and (mon_compte()->>'limite_camions')::int = 6 as ok_reglage \gset
\if :ok_reglage \else \echo 'ÉCHEC réglage max_camions' \quit \endif
reset role;
update entreprises set max_chauffeurs = 2 where id = :'ea';
set role authenticated;
select (mon_compte()->>'limite_chauffeurs')::int = 2 and essai('select count(*) from reglages') <> 'ok' as ok_exception \gset
\if :ok_exception \else \echo 'ÉCHEC exception par entreprise ou réglages lisibles' \quit \endif
reset role;
update entreprises set max_chauffeurs = null where id = :'ea';
update reglages set valeur = 5 where cle = 'max_camions';
delete from camions where entreprise_id = :'ea' and nom = 'Six';
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-00000000000b', false);

-- Code d'accès offert (entreprise créée à la main, comme pour un client à qui on offre l'accès).
reset role;
do $$ declare e uuid; begin
  insert into entreprises (nom, code) values ('Offerte', 'OFFERT') returning id into e;
  insert into abonnements (entreprise_id, offre, statut) values (e, 'offert', 'actif');
  insert into camions (entreprise_id, nom) values (e, 'C1'), (e, 'C2'), (e, 'C3'), (e, 'C4');
end $$;
insert into codes_acces (code, entreprise_id, role) select 'OFFERT-TEST', id, 'proprietaire' from entreprises where code = 'OFFERT';
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-00000000000c', false);
select utiliser_code_acces('offert-test') is not null as ok_code \gset
select (mon_compte()->'abonnement'->>'offre') = 'offert' and (mon_compte()->>'acces')::boolean as ok_offert \gset
\if :ok_offert \else \echo 'ÉCHEC accès offert' \quit \endif
select count(*) = 4 as ok_camions from camions \gset
\if :ok_camions \else \echo 'ÉCHEC camions accès offert' \quit \endif

-- Chauffeur : mauvais code, puis bon code ; ne voit que la tournée envoyée/visible, sans notes.
select set_config('test.uid', '', false);
reset role;
select code as ce from entreprises where id = :'ea' \gset
update tournees set envoyee = true where id = :'t1';
set role anon;
select chauffeur_noms(:'ce') @> '[{"nom":"Karim"}]' and jsonb_array_length(chauffeur_noms(:'ce')) = 5 as ok_noms \gset
\if :ok_noms \else \echo 'ÉCHEC noms' \quit \endif
select chauffeur_connexion(:'ce', :'c1', '0000') is null as ok_refus \gset
\if :ok_refus \else \echo 'ÉCHEC refus' \quit \endif
select chauffeur_connexion(:'ce', :'c1', '1234') as jeton \gset
select jsonb_array_length(chauffeur_tournees(:'jeton')->'tournees') = 1 as ok_une \gset
\if :ok_une \else \echo 'ÉCHEC visibilité' \quit \endif
select position('SECRET' in chauffeur_tournees(:'jeton')::text) = 0 as ok_notes \gset
\if :ok_notes \else \echo 'ÉCHEC notes visibles' \quit \endif
select chauffeur_tournees(:'jeton')->'tournees'->0->'arrets'->0->>'nom' = 'Martin' as ok_ordre \gset
\if :ok_ordre \else \echo 'ÉCHEC ordre' \quit \endif
select chauffeur_marquer(:'jeton', :'t1', :'f1', 'ok', 1)->>:'f1' = 'ok' as ok_marq \gset
\if :ok_marq \else \echo 'ÉCHEC marquage' \quit \endif
-- Photo de preuve : sur un arrêt de sa tournée seulement, horodatée, visible dans chauffeur_tournees.
select chauffeur_preuve(:'jeton', :'t1', :'f1', 'data:image/jpeg;base64,AAAA', now() - interval '1 hour') < now() as ok_preuve \gset
\if :ok_preuve \else \echo 'ÉCHEC photo de preuve' \quit \endif
select essai(format('select chauffeur_preuve(%L, %L, %L, ''data:image/jpeg;base64,AAAA'')', :'jeton', :'t1', gen_random_uuid())) <> 'ok' as ok_preuve_arret \gset
\if :ok_preuve_arret \else \echo 'ÉCHEC photo sur un arrêt inconnu' \quit \endif
select essai(format('select chauffeur_marquer(%L, %L, ''x'', ''ok'')', :'jeton', :'t1')) <> 'ok' as ok_marq_inconnu \gset
\if :ok_marq_inconnu \else \echo 'ÉCHEC marquage d''un arrêt inconnu' \quit \endif
select essai(format('select chauffeur_preuve(%L, %L, %L, ''data:text/html;base64,AAAA'')', :'jeton', :'t1', :'f1')) <> 'ok' as ok_preuve_type \gset
\if :ok_preuve_type \else \echo 'ÉCHEC photo non JPEG acceptée' \quit \endif
select chauffeur_tournees(:'jeton')->'tournees'->0->'preuves' ? :'f1' as ok_preuve_vue \gset
\if :ok_preuve_vue \else \echo 'ÉCHEC photo absente côté chauffeur' \quit \endif
-- Départ et retour au dépôt pointés par le chauffeur : heure jamais dans le futur, effaçable, et pointage inconnu refusé.
select (chauffeur_pointer(:'jeton', :'t1', 'depart', now() - interval '3 hours')->>'parti_le')::timestamptz < now()
   and (chauffeur_pointer(:'jeton', :'t1', 'retour', now() + interval '5 hours')->>'rentre_le')::timestamptz <= now() as ok_pointage \gset
\if :ok_pointage \else \echo 'ÉCHEC pointage départ et retour' \quit \endif
reset role;
update tournees set camion_id = (select id from camions where entreprise_id = :'ea' limit 1) where id = :'t1';
set role anon;
-- Compteur du camion : celui du retour jamais inférieur au départ, proposé ensuite comme dernier compteur connu.
select (chauffeur_pointer(:'jeton', :'t1', 'depart', now() - interval '3 hours', 120000)->>'km_depart')::int = 120000 as ok_cpt \gset
\if :ok_cpt \else \echo 'ÉCHEC compteur au départ' \quit \endif
select essai(format('select chauffeur_pointer(%L, %L, ''retour'', now(), 119000)', :'jeton', :'t1')) <> 'ok' as ok_cpt_refus \gset
\if :ok_cpt_refus \else \echo 'ÉCHEC compteur de retour inférieur accepté' \quit \endif
select (chauffeur_pointer(:'jeton', :'t1', 'retour', now(), 120065)->>'km_retour')::int = 120065 as x \gset
select (chauffeur_tournees(:'jeton')->'tournees'->0->'camion'->>'compteur')::int = 120065 and :'x' as ok_cpt_retour \gset
\if :ok_cpt_retour \else \echo 'ÉCHEC compteur au retour ou dernier compteur connu' \quit \endif
-- Remarque de fin de tournée (fiche de synthèse).
select chauffeur_remarque(:'jeton', :'t1', '  Benne pleine  ') = 'Benne pleine' as x \gset
select :'x' and chauffeur_tournees(:'jeton')->'tournees'->0->>'remarque' = 'Benne pleine' as ok_remarque \gset
\if :ok_remarque \else \echo 'ÉCHEC remarque du chauffeur' \quit \endif
-- Étape sautée (« je n'y vais pas ») avec motif ; le motif disparaît si l'étape est finalement faite.
select chauffeur_marquer(:'jeton', :'t1', :'f1', 'saute', null, 'Route barrée')->>:'f1' = 'saute' as x \gset
select :'x' and chauffeur_tournees(:'jeton')->'tournees'->0->'motifs'->>:'f1' = 'Route barrée' as ok_saute \gset
\if :ok_saute \else \echo 'ÉCHEC étape sautée' \quit \endif
select chauffeur_marquer(:'jeton', :'t1', :'f1', 'ok', 1)->>:'f1' = 'ok' as x \gset
select :'x' and not (chauffeur_tournees(:'jeton')->'tournees'->0->'motifs' ? :'f1') as ok_saute_reprise \gset
\if :ok_saute_reprise \else \echo 'ÉCHEC reprise d''une étape sautée' \quit \endif
select chauffeur_tournees(:'jeton')->'tournees'->0->>'rentre_le' is not null as ok_pointage_vu \gset
\if :ok_pointage_vu \else \echo 'ÉCHEC pointage absent côté chauffeur' \quit \endif
select chauffeur_pointer(:'jeton', :'t1', 'retour', null)->>'rentre_le' is null as ok_pointage_efface \gset
\if :ok_pointage_efface \else \echo 'ÉCHEC annulation du retour' \quit \endif
select essai(format('select chauffeur_pointer(%L, %L, ''pause'', now())', :'jeton', :'t1')) <> 'ok'
   and essai(format('select chauffeur_pointer(''faux'', %L, ''depart'', now())', :'t1')) <> 'ok' as ok_pointage_refus \gset
\if :ok_pointage_refus \else \echo 'ÉCHEC pointage inconnu ou sans session accepté' \quit \endif
select essai('select * from preuves') <> 'ok' as ok_preuve_anon \gset
\if :ok_preuve_anon \else \echo 'ÉCHEC : anon lit les photos' \quit \endif
select essai('select * from fiches') <> 'ok' as ok_anon \gset
\if :ok_anon \else \echo 'ÉCHEC : anon lit les fiches' \quit \endif
select essai('update chauffeurs set code = ''0000''') <> 'ok' as ok_anon2 \gset
\if :ok_anon2 \else \echo 'ÉCHEC : anon modifie' \quit \endif
-- Verrouillage après 5 échecs.
select chauffeur_connexion(:'ce', :'c1', '1111'), chauffeur_connexion(:'ce', :'c1', '1111'), chauffeur_connexion(:'ce', :'c1', '1111'), chauffeur_connexion(:'ce', :'c1', '1111'), chauffeur_connexion(:'ce', :'c1', '1111');
reset role;
select bloque_jusqua > now() as ok_bloque from chauffeurs where id = :'c1' \gset
\if :ok_bloque \else \echo 'ÉCHEC blocage' \quit \endif
-- Fiche supprimée : sort de la tournée.
delete from fiches where id = :'f1';
select array_length(arrets, 1) = 1 and not (statuts ? :'f1') as ok_retrait from tournees where id = :'t1' \gset
\if :ok_retrait \else \echo 'ÉCHEC retrait' \quit \endif
-- Conservation : seule l'entreprise sans accès depuis plus de 6 mois est effacée, et le vieux compte orphelin.
set role authenticated;
select essai('select purger_donnees()') = '42501' as ok_purge_droit \gset
reset role;
\if :ok_purge_droit \else \echo 'ÉCHEC : purge appelable par un utilisateur' \quit \endif
update abonnements set fin_essai = now() - interval '7 months', maj_le = now() - interval '7 months' where entreprise_id = :'eb';
insert into auth.users (id, created_at) values ('00000000-0000-0000-0000-00000000000d', now() - interval '1 year');
select purger_donnees() as purge \gset
select (select count(*) from entreprises where id = :'eb') = 0
   and (select count(*) from entreprises where id = :'ea') = 1
   and (select count(*) from entreprises where code = 'OFFERT') = 1
   and (select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000000d') = 0
   and (select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000000b') = 1 as ok_purge \gset
\if :ok_purge \else \echo 'ÉCHEC purge' :'purge' \quit \endif
-- Un 6e chauffeur ajouté en direct (au-dessus de la limite) ne peut pas se connecter.
alter table chauffeurs disable trigger chauffeur_limite;
insert into chauffeurs (entreprise_id, nom, code) values (:'ea', 'Zoé', '9999') returning id as c6 \gset
alter table chauffeurs enable trigger chauffeur_limite;
set role anon;
select jsonb_array_length(chauffeur_noms(:'ce')) = 5 and essai(format('select chauffeur_connexion(%L, %L, ''9999'')', :'ce', :'c6')) <> 'ok' as ok_hors_limite \gset
reset role;
\if :ok_hors_limite \else \echo 'ÉCHEC chauffeur hors limite' \quit \endif
-- Import en deux temps : file de fichiers lus par n'importe quel poste de l'entreprise.
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
insert into tournees (entreprise_id, import) values (:'ea', '{"etat":"envoi"}') returning id as ti \gset
insert into fiches (entreprise_id, nom) values (:'ea', 'Lu 1') returning id as fl1 \gset
insert into fiches (entreprise_id, nom) values (:'ea', 'Lu 2') returning id as fl2 \gset
insert into storage.objects (bucket_id, name) values ('imports', :'ea' || '/' || :'ti' || '/a.jpg');
insert into import_fichiers (entreprise_id, tournee_id, chemin, nom) values (:'ea', :'ti', :'ea' || '/' || :'ti' || '/a.jpg', 'a.jpg'), (:'ea', :'ti', :'ea' || '/' || :'ti' || '/b.jpg', 'b.jpg');
select (prendre_fichier(:'ea')).id as fi1 \gset
select (prendre_fichier(:'ea')).id as fi2 \gset
select (prendre_fichier(:'ea')).id is null as ok_file_vide \gset
\if :ok_file_vide \else \echo 'ÉCHEC : un fichier pris deux fois' \quit \endif
select (import->>'etat') = 'lecture' as ok_lecture from tournees where id = :'ti' \gset
\if :ok_lecture \else \echo 'ÉCHEC état lecture' \quit \endif
select fichier_lu(:'fi1', array[:'fl1', :'fl1']::uuid[]) is not null as x \gset
select arrets = array[:'fl1']::uuid[] and (import->>'fait')::int = 1 as ok_lu1 from tournees where id = :'ti' \gset
\if :ok_lu1 \else \echo 'ÉCHEC premier fichier lu' \quit \endif
select fichier_lu(:'fi2', array[:'fl2', :'fl1']::uuid[]) is not null as x \gset
select arrets = array[:'fl1', :'fl2']::uuid[] and import is null and (select count(*) from import_fichiers where tournee_id = :'ti') = 0 as ok_fini from tournees where id = :'ti' \gset
\if :ok_fini \else \echo 'ÉCHEC import terminé' \quit \endif
-- Une autre entreprise ne voit ni ne prend les fichiers, ni ne dépose dans le dossier d'une autre.
insert into import_fichiers (entreprise_id, tournee_id, chemin, nom) values (:'ea', :'ti', 'x', 'c.jpg');
select set_config('test.uid', '00000000-0000-0000-0000-00000000000b', false);
select (prendre_fichier(:'ea')).id is null and (select count(*) from import_fichiers) = 0 as ok_isole \gset
\if :ok_isole \else \echo 'ÉCHEC isolement des imports' \quit \endif
select essai(format('insert into storage.objects (bucket_id, name) values (''imports'', %L)', :'ea' || '/z.jpg')) <> 'ok' as ok_stock_isole \gset
\if :ok_stock_isole \else \echo 'ÉCHEC isolement du stockage' \quit \endif
-- Types d'intervention : propres à l'entreprise.
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', false);
insert into types_intervention (entreprise_id, nom, duree) values (:'ea', 'Collecte', 12) returning id as ty \gset
reset role;
select arrets[1] as fa from tournees where id = :'t1' \gset
update types_intervention set champs = '[{"id":"vol","libelle":"Volume","type":"nombre","qui":"voit"},{"id":"interne","libelle":"Interne","type":"texte","qui":"bureau"},{"id":"fait","libelle":"Enlevé","type":"nombre","qui":"remplit"}]' where id = :'ty';
update fiches set type_id = :'ty', donnees = '{"vol":3,"interne":"SECRET2"}' where id = :'fa';
update tournees set type_id = :'ty', depart = '07:30' where id = :'t1';
set role anon;
select position('SECRET2' in chauffeur_tournees(:'jeton')::text) = 0 and chauffeur_tournees(:'jeton')->'tournees'->0->'arrets'->0->'donnees'->>'vol' = '3' as ok_champs_vus \gset
\if :ok_champs_vus \else \echo 'ÉCHEC champs montrés au chauffeur' \quit \endif
select chauffeur_donnees(:'jeton', :'t1', :'fa', '{"fait":2,"interne":"pirate","vol":9}') ? 'fait' as x \gset
reset role;
-- La saisie est gardée dans la tournée (historique de chaque passage), jamais sur la fiche.
select f.donnees->>'interne' = 'SECRET2' and f.donnees->>'vol' = '3' and not (f.donnees ? 'fait')
   and t.saisies->:'fa'->>'fait' = '2' and not (t.saisies->:'fa' ? 'interne') and not (t.saisies->:'fa' ? 'vol') as ok_saisie
  from fiches f, tournees t where f.id = :'fa' and t.id = :'t1' \gset
\if :ok_saisie \else \echo 'ÉCHEC saisie du chauffeur limitée aux champs à remplir' \quit \endif
set role anon;
select chauffeur_donnees(:'jeton', :'t1', :'fa', '{"fait":null}') = '{}'::jsonb
   and chauffeur_tournees(:'jeton')->'tournees'->0->'saisies' ? :'fa' as ok_saisie_vue \gset
\if :ok_saisie_vue \else \echo 'ÉCHEC effacement ou lecture des saisies du passage' \quit \endif
reset role;
set role authenticated;
select (select count(*) from preuves) = 1 as ok_preuve_admin \gset
\if :ok_preuve_admin \else \echo 'ÉCHEC photo invisible au bureau' \quit \endif
select set_config('test.uid', '00000000-0000-0000-0000-00000000000b', false);
select (select count(*) from types_intervention) = 0 and (select count(*) from preuves) = 0 as ok_types_isoles \gset
\if :ok_types_isoles \else \echo 'ÉCHEC isolement des types et photos' \quit \endif
reset role;
\echo 'TOUS LES TESTS SQL PASSENT'
