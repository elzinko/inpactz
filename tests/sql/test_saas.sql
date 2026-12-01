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

-- Essai terminé : formule gratuite, écriture oui, un seul chauffeur.
reset role;
update abonnements set fin_essai = now() - interval '1 day' where entreprise_id = :'eb';
set role authenticated;
select essai(format('insert into camions (entreprise_id, nom) values (%L, ''X'')', :'eb')) = 'ok' as ok_gratuit \gset
\if :ok_gratuit \else \echo 'ÉCHEC : formule gratuite en lecture seule' \quit \endif
select not (mon_compte()->>'pro')::boolean and (mon_compte()->>'limite_chauffeurs')::int = 1 as ok_compte_gratuit \gset
\if :ok_compte_gratuit \else \echo 'ÉCHEC mon_compte gratuit' \quit \endif
select essai(format('insert into chauffeurs (entreprise_id, nom, code) values (%L, ''Un'', ''1111'')', :'eb')) = 'ok' as ok_ch1 \gset
\if :ok_ch1 \else \echo 'ÉCHEC premier chauffeur gratuit' \quit \endif
select essai(format('insert into chauffeurs (entreprise_id, nom, code) values (%L, ''Deux'', ''2222'')', :'eb')) = 'P0001' as ok_ch2 \gset
\if :ok_ch2 \else \echo 'ÉCHEC : deuxième chauffeur accepté en formule gratuite' \quit \endif
-- Essai en cours (A) : jusqu'à 5 chauffeurs.
select set_config('test.uid', '00000000-0000-0000-0000-00000000000a', false);
insert into chauffeurs (entreprise_id, nom, code) select :'ea', 'Ch' || i, '2000' from generate_series(2, 5) i;
select essai(format('insert into chauffeurs (entreprise_id, nom, code) values (%L, ''Six'', ''6666'')', :'ea')) = 'P0001' as ok_ch6 \gset
\if :ok_ch6 \else \echo 'ÉCHEC : sixième chauffeur accepté' \quit \endif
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
-- Entreprise A, essai lui aussi fini depuis 7 mois, mais administrateur connecté récemment : gardée.
update abonnements set fin_essai = now() - interval '7 months', maj_le = now() - interval '7 months' where entreprise_id = :'ea';
update auth.users set created_at = now() - interval '1 year', last_sign_in_at = now() - interval '7 months' where id = '00000000-0000-0000-0000-00000000000b';
update auth.users set created_at = now() - interval '1 year', last_sign_in_at = now() - interval '2 days' where id = '00000000-0000-0000-0000-00000000000a';
insert into auth.users (id, created_at) values ('00000000-0000-0000-0000-00000000000d', now() - interval '1 year');
select purger_donnees() as purge \gset
select (select count(*) from entreprises where id = :'eb') = 0
   and (select count(*) from entreprises where id = :'ea') = 1
   and (select count(*) from entreprises where code = 'OFFERT') = 1
   and (select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000000d') = 0
   and (select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000000a') = 1 as ok_purge \gset
\if :ok_purge \else \echo 'ÉCHEC purge' :'purge' \quit \endif
-- A est repassée en formule gratuite : seul son premier chauffeur (Karim) peut se connecter.
set role anon;
select jsonb_array_length(chauffeur_noms(:'ce')) = 1 and chauffeur_noms(:'ce')->0->>'nom' = 'Karim' as ok_limite_noms \gset
\if :ok_limite_noms \else \echo 'ÉCHEC noms après fin d''essai' \quit \endif
reset role;
\echo 'TOUS LES TESTS SQL PASSENT'
