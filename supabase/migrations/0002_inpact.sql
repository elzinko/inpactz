-- Entreprise In'pact : accès offert (sans abonnement payant), flotte R1, R2, R3, IVECO.
-- Le code d'accès qui permet à In'pact de rattacher son compte n'est pas dans le dépôt :
-- il est créé directement en base (table codes_acces).
do $$
declare e uuid;
begin
  if exists (select 1 from public.entreprises where code = 'INPACT') then return; end if;
  insert into public.entreprises (nom, code, depot_adresse, depot_lat, depot_lon)
    values ('In''pact', 'INPACT', 'Vernou-la-Celle-sur-Seine', 48.3868, 2.8395) returning id into e;
  insert into public.abonnements (entreprise_id, offre, statut) values (e, 'offert', 'actif');
  insert into public.camions (entreprise_id, nom, descr) values
    (e, 'R1', ''), (e, 'R2', ''), (e, 'R3', ''), (e, 'IVECO', '');
end $$;
