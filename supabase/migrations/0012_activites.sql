-- Types d'intervention, heure de départ des tournées, photos de preuve du chauffeur, bilan mensuel.
-- Script rejouable sans risque.

-- Types d'intervention propres à chaque entreprise (ex. collecte, livraison, enlèvement…).
create table if not exists public.types_intervention (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises on delete cascade,
  nom text not null,
  descr text not null default '',
  couleur text not null default '#2f6fdf' check (couleur ~ '^#[0-9a-fA-F]{6}$'),
  duree int not null default 8 check (duree between 0 and 600),   -- minutes sur place à chaque arrêt
  archive boolean not null default false,                         -- archivé : plus proposé, gardé sur les anciennes tournées
  ordre int not null default 0,
  cree_le timestamptz not null default now()
);
alter table public.types_intervention add column if not exists archive boolean not null default false;
alter table public.types_intervention add column if not exists ordre int not null default 0;
create index if not exists types_intervention_ent on public.types_intervention (entreprise_id);
alter table public.types_intervention enable row level security;
grant select, insert, update, delete on public.types_intervention to authenticated;
drop policy if exists lire on public.types_intervention;
drop policy if exists ajouter on public.types_intervention;
drop policy if exists modifier on public.types_intervention;
drop policy if exists supprimer on public.types_intervention;
create policy lire on public.types_intervention for select to authenticated using (est_membre(entreprise_id));
create policy ajouter on public.types_intervention for insert to authenticated with check (est_membre(entreprise_id) and acces_actif(entreprise_id));
create policy modifier on public.types_intervention for update to authenticated using (est_membre(entreprise_id)) with check (est_membre(entreprise_id) and acces_actif(entreprise_id));
create policy supprimer on public.types_intervention for delete to authenticated using (est_membre(entreprise_id) and acces_actif(entreprise_id));

-- Champs propres au type : [{ id, libelle, type, options[], unite, qui, alias }]
--   type : texte | long | nombre | date | heure | case | choix | multiple | telephone | email
--   qui  : bureau (jamais envoyé au chauffeur) | voit (montré au chauffeur) | remplit (saisi par le chauffeur sur place)
alter table public.types_intervention add column if not exists champs jsonb not null default '[]'::jsonb;
-- Valeurs de ces champs sur chaque fiche : { "<id du champ>": valeur }.
alter table public.fiches add column if not exists donnees jsonb not null default '{}'::jsonb;
alter table public.fiches add column if not exists type_id uuid references public.types_intervention on delete set null;
alter table public.tournees add column if not exists type_id uuid references public.types_intervention on delete set null;
-- Heure de départ du dépôt (« 07:30 ») : sert à vérifier les horaires d'ouverture à l'heure d'arrivée prévue.
alter table public.tournees add column if not exists depart text not null default '' check (depart = '' or depart ~ '^[0-2][0-9]:[0-5][0-9]$');
-- Tournée type (modèle relancé à la demande, jamais envoyée) : son nom ; vide pour une tournée normale.
alter table public.tournees add column if not exists modele text not null default '';
-- Heures réelles pointées par le chauffeur : départ du dépôt et retour au dépôt.
alter table public.tournees add column if not exists parti_le timestamptz;
alter table public.tournees add column if not exists rentre_le timestamptz;
-- Compteur kilométrique du camion relevé par le chauffeur au départ et au retour.
alter table public.tournees add column if not exists km_depart int check (km_depart between 0 and 9999999);
alter table public.tournees add column if not exists km_retour int check (km_retour between 0 and 9999999);
-- Motif donné par le chauffeur pour une étape où il n'est pas allé (statut « saute »).
alter table public.tournees add column if not exists motifs jsonb not null default '{}';
-- Remarque du chauffeur en fin de tournée (fiche de synthèse).
alter table public.tournees add column if not exists remarque text not null default '' check (length(remarque) <= 2000);
-- Kilomètres économisés par l'ordre calculé, par rapport à l'ordre de saisie (bilan mensuel).
alter table public.tournees add column if not exists gain_km double precision;

-- Photos de preuve prises par le chauffeur au passage (une par arrêt, la dernière remplace la précédente).
create table if not exists public.preuves (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises on delete cascade,
  tournee_id uuid not null references public.tournees on delete cascade,
  arret text not null,
  image text not null check (image like 'data:image/jpeg;base64,%' and length(image) < 900000),
  prise_le timestamptz not null default now(),
  unique (tournee_id, arret)
);
create index if not exists preuves_ent on public.preuves (entreprise_id, prise_le);
alter table public.preuves enable row level security;
grant select, delete on public.preuves to authenticated;
drop policy if exists lire on public.preuves;
drop policy if exists supprimer on public.preuves;
create policy lire on public.preuves for select to authenticated using (est_membre(entreprise_id));
create policy supprimer on public.preuves for delete to authenticated using (est_membre(entreprise_id) and acces_actif(entreprise_id));

-- Arrêt de la tournée (fiche ou déchetterie de fin). Sans déchetterie, la comparaison « D:… » vaut null : coalesce l'écarte.
create or replace function public.arret_connu(t public.tournees, p_arret text) returns boolean
language sql stable as $$
  select coalesce(p_arret = any(select x::text from unnest(t.arrets) x), false)
      or coalesce(p_arret = 'D:' || t.dechetterie_id::text, false)
$$;

-- Marquage par le chauffeur : même vérification de l'arrêt (un arrêt inconnu était accepté sur une tournée sans déchetterie).
-- « saute » : le chauffeur n'y va pas (motif facultatif) ; ses kilomètres sortent de l'estimation.
drop function if exists public.chauffeur_marquer(text, uuid, text, text, int);
create or replace function public.chauffeur_marquer(p_jeton text, p_tournee uuid, p_arret text, p_valeur text, p_etape int default null, p_motif text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c chauffeurs; t tournees;
begin
  c := chauffeur_par_jeton(p_jeton);
  if c.id is null then raise exception 'Session expirée' using errcode = '28000'; end if;
  select * into t from tournees where id = p_tournee and chauffeur_id = c.id for update;
  if not found or not tournee_visible(t) then raise exception 'Tournée introuvable'; end if;
  if p_arret is not null then
    if not arret_connu(t, p_arret) then raise exception 'Arrêt inconnu'; end if;
    if p_valeur in ('ok', 'ko', 'saute') then
      update tournees set statuts = statuts || jsonb_build_object(p_arret, p_valeur) where id = t.id;
    else
      update tournees set statuts = statuts - p_arret where id = t.id;
    end if;
    if p_valeur = 'saute' and nullif(trim(p_motif), '') is not null then
      update tournees set motifs = motifs || jsonb_build_object(p_arret, left(trim(p_motif), 300)) where id = t.id;
    else
      update tournees set motifs = motifs - p_arret where id = t.id;
    end if;
  end if;
  if p_etape is not null then update tournees set etape = greatest(0, p_etape) where id = t.id; end if;
  return (select statuts from tournees where id = t.id);
end $$;

-- Photo envoyée par le chauffeur (connecté par son code, pas par un compte) : seulement sur un arrêt de ses tournées.
create or replace function public.chauffeur_preuve(p_jeton text, p_tournee uuid, p_arret text, p_image text, p_prise timestamptz default null) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare c chauffeurs; t tournees; le timestamptz;
begin
  c := chauffeur_par_jeton(p_jeton);
  if c.id is null then raise exception 'Session expirée' using errcode = '28000'; end if;
  select * into t from tournees where id = p_tournee and chauffeur_id = c.id;
  if not found or not tournee_visible(t) then raise exception 'Tournée introuvable'; end if;
  if not arret_connu(t, p_arret) then raise exception 'Arrêt inconnu'; end if;
  if p_image is null or p_image not like 'data:image/jpeg;base64,%' or length(p_image) >= 900000 then
    raise exception 'Photo trop lourde ou illisible';
  end if;
  -- Heure de la prise de vue (photo envoyée plus tard si le téléphone était hors réseau), jamais dans le futur.
  le := least(coalesce(p_prise, now()), now());
  insert into preuves (entreprise_id, tournee_id, arret, image, prise_le) values (t.entreprise_id, t.id, p_arret, p_image, le)
  on conflict (tournee_id, arret) do update set image = excluded.image, prise_le = excluded.prise_le;
  return le;
end $$;

-- Pointage du chauffeur : départ du dépôt ou retour au dépôt. L'heure vient du téléphone (pointage gardé hors réseau
-- puis envoyé plus tard) : jamais dans le futur, au plus 2 jours en arrière. Sans heure : pointage effacé.
-- Compteur du camion : facultatif, gardé s'il n'est pas redonné ; celui du retour jamais inférieur à celui du départ.
drop function if exists public.chauffeur_pointer(text, uuid, text, timestamptz);
create or replace function public.chauffeur_pointer(p_jeton text, p_tournee uuid, p_quoi text, p_quand timestamptz default null, p_compteur int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c chauffeurs; t tournees; le timestamptz;
begin
  c := chauffeur_par_jeton(p_jeton);
  if c.id is null then raise exception 'Session expirée' using errcode = '28000'; end if;
  select * into t from tournees where id = p_tournee and chauffeur_id = c.id for update;
  if not found or not tournee_visible(t) then raise exception 'Tournée introuvable'; end if;
  if p_quoi not in ('depart', 'retour') then raise exception 'Pointage inconnu'; end if;
  le := case when p_quand is null then null else greatest(least(p_quand, now()), now() - interval '2 days') end;
  if p_compteur is not null and (p_compteur < 0 or p_compteur > 9999999) then raise exception 'Compteur illisible'; end if;
  if p_quoi = 'depart' then
    if p_compteur is not null and t.km_retour is not null and p_compteur > t.km_retour then raise exception 'Compteur de départ supérieur au retour'; end if;
    update tournees set parti_le = le, km_depart = case when le is null then null else coalesce(p_compteur, km_depart) end where id = t.id;
  else
    if p_compteur is not null and t.km_depart is not null and p_compteur < t.km_depart then raise exception 'Compteur de retour inférieur au départ'; end if;
    update tournees set rentre_le = le, km_retour = case when le is null then null else coalesce(p_compteur, km_retour) end where id = t.id;
  end if;
  return (select jsonb_build_object('parti_le', parti_le, 'rentre_le', rentre_le, 'km_depart', km_depart, 'km_retour', km_retour) from tournees where id = t.id);
end $$;

-- Remarque du chauffeur sur la fiche de synthèse de sa tournée.
create or replace function public.chauffeur_remarque(p_jeton text, p_tournee uuid, p_texte text) returns text
language plpgsql security definer set search_path = public as $$
declare c chauffeurs; t tournees;
begin
  c := chauffeur_par_jeton(p_jeton);
  if c.id is null then raise exception 'Session expirée' using errcode = '28000'; end if;
  select * into t from tournees where id = p_tournee and chauffeur_id = c.id for update;
  if not found or not tournee_visible(t) then raise exception 'Tournée introuvable'; end if;
  update tournees set remarque = left(trim(coalesce(p_texte, '')), 2000) where id = t.id;
  return (select remarque from tournees where id = t.id);
end $$;

-- Valeurs des champs de la fiche que le chauffeur peut voir (jamais les champs « bureau »).
create or replace function public.champs_chauffeur(f public.fiches, p_qui text[]) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb)
    from jsonb_each(f.donnees) k
   where k.key in (select ch->>'id' from types_intervention y, jsonb_array_elements(y.champs) ch
                    where y.id = f.type_id and ch->>'qui' = any(p_qui))
$$;

-- Saisie du chauffeur sur place : seulement les champs « remplit » du type de la fiche, sur un arrêt de ses tournées.
create or replace function public.chauffeur_donnees(p_jeton text, p_tournee uuid, p_fiche uuid, p_donnees jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c chauffeurs; t tournees; f fiches; ok jsonb;
begin
  c := chauffeur_par_jeton(p_jeton);
  if c.id is null then raise exception 'Session expirée' using errcode = '28000'; end if;
  select * into t from tournees where id = p_tournee and chauffeur_id = c.id;
  if not found or not tournee_visible(t) or not (p_fiche = any(t.arrets)) then raise exception 'Arrêt inconnu'; end if;
  select * into f from fiches where id = p_fiche for update;
  if jsonb_typeof(p_donnees) <> 'object' or length(p_donnees::text) > 20000 then raise exception 'Données illisibles'; end if;
  select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) into ok
    from jsonb_each(p_donnees) k
   where k.key in (select ch->>'id' from types_intervention y, jsonb_array_elements(y.champs) ch where y.id = f.type_id and ch->>'qui' = 'remplit');
  update fiches set donnees = donnees || ok where id = f.id;
  return champs_chauffeur((select x from fiches x where x.id = f.id), array['voit', 'remplit']);
end $$;

-- Les tournées du chauffeur : en plus, l'heure de départ, le type et les arrêts déjà photographiés.
create or replace function public.chauffeur_tournees(p_jeton text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c chauffeurs;
begin
  c := chauffeur_par_jeton(p_jeton);
  if c.id is null then raise exception 'Session expirée' using errcode = '28000'; end if;
  return jsonb_build_object(
    'chauffeur', jsonb_build_object('id', c.id, 'nom', c.nom),
    'entreprise', (select jsonb_build_object('nom', e.nom, 'depot', jsonb_build_object('adr', e.depot_adresse, 'lat', e.depot_lat, 'lon', e.depot_lon)) from entreprises e where e.id = c.entreprise_id),
    'types', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'nom', y.nom, 'couleur', y.couleur, 'duree', y.duree, 'archive', y.archive,
               'champs', (select coalesce(jsonb_agg(ch), '[]'::jsonb) from jsonb_array_elements(y.champs) ch where ch->>'qui' in ('voit', 'remplit'))))
             from types_intervention y where y.entreprise_id = c.entreprise_id), '[]'::jsonb),
    'tournees', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'date', t.date, 'envoyee', true, 'statuts', t.statuts, 'etape', t.etape, 'trace', t.trace,
        'depart', t.depart, 'type', t.type_id, 'parti_le', t.parti_le, 'rentre_le', t.rentre_le, 'km_depart', t.km_depart, 'km_retour', t.km_retour, 'motifs', t.motifs, 'remarque', t.remarque,
        'preuves', coalesce((select jsonb_object_agg(p.arret, p.prise_le) from preuves p where p.tournee_id = t.id), '{}'::jsonb),
        'camion', (select jsonb_build_object('nom', k.nom, 'descr', k.descr,
                     -- dernier compteur relevé sur ce camion (proposé au départ ; une erreur passée ne bloque pas la saisie)
                     'compteur', (select coalesce(x.km_retour, x.km_depart) from tournees x
                                   where x.camion_id = k.id and coalesce(x.km_retour, x.km_depart) is not null
                                   order by coalesce(x.rentre_le, x.parti_le) desc nulls last limit 1)) from camions k where k.id = t.camion_id),
        'equipiers', (select coalesce(jsonb_agg(q.nom order by array_position(t.equipiers, q.id)), '[]') from equipiers q where q.id = any(t.equipiers)),
        'dech', (select jsonb_build_object('id', d.id, 'nom', d.nom, 'adr', d.adr, 'cp', d.cp, 'ville', d.ville, 'tel', d.tel,
                   'horaires', d.horaires, 'infos', d.infos, 'lat', d.lat, 'lon', d.lon) from dechetteries d where d.id = t.dechetterie_id),
        'arrets', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nom', f.nom, 'prenom', f.prenom, 'tel', f.tel,
                     'adr', f.adr, 'cp', f.cp, 'ville', f.ville, 'infos', f.infos, 'lat', f.lat, 'lon', f.lon, 'type_id', f.type_id,
                     'donnees', champs_chauffeur(f, array['voit', 'remplit'])) order by a.n), '[]')
                   from unnest(t.arrets) with ordinality a(id, n) join fiches f on f.id = a.id)
      ) order by t.date)
      from tournees t
      where t.chauffeur_id = c.id and tournee_visible(t) and t.date >= current_date - 30), '[]'::jsonb));
end $$;

revoke all on function public.chauffeur_remarque(text, uuid, text), public.chauffeur_pointer(text, uuid, text, timestamptz, int), public.chauffeur_preuve(text, uuid, text, text, timestamptz), public.chauffeur_donnees(text, uuid, uuid, jsonb), public.champs_chauffeur(public.fiches, text[]) from public;
grant execute on function public.chauffeur_remarque(text, uuid, text), public.chauffeur_marquer(text, uuid, text, text, int, text), public.chauffeur_pointer(text, uuid, text, timestamptz, int), public.chauffeur_preuve(text, uuid, text, text, timestamptz), public.chauffeur_donnees(text, uuid, uuid, jsonb), public.chauffeur_tournees(text) to anon, authenticated;
