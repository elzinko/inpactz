-- Tournée PAV : SaaS multi-entreprises.
-- Chaque ligne appartient à une entreprise. Les administrateurs (comptes Supabase Auth)
-- ne voient que les données de leur entreprise (RLS). Les chauffeurs n'ont pas de compte :
-- ils se connectent avec le code de l'entreprise, leur nom et un code à 4 chiffres,
-- et passent uniquement par les fonctions chauffeur_* qui ne renvoient que leurs tournées.

-- ---------------------------------------------------------------- entreprises
create table public.entreprises (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(trim(nom)) between 1 and 120),
  code text not null unique,                 -- code donné aux chauffeurs (ex. INPACT)
  depot_adresse text not null default '',
  depot_lat double precision,
  depot_lon double precision,
  vehicule jsonb,                            -- gabarit pour le routage (hauteur, largeur…)
  cree_le timestamptz not null default now()
);

create table public.membres (
  entreprise_id uuid not null references public.entreprises on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'admin' check (role in ('proprietaire', 'admin')),
  cree_le timestamptz not null default now(),
  primary key (entreprise_id, user_id)
);
create index on public.membres (user_id);

-- Abonnement : écrit uniquement par le serveur (création d'entreprise, webhook du prestataire
-- de paiement avec la clé service). Les administrateurs le lisent.
create table public.abonnements (
  entreprise_id uuid primary key references public.entreprises on delete cascade,
  offre text not null default 'essai' check (offre in ('essai', 'pro', 'offert')),
  statut text not null default 'essai' check (statut in ('essai', 'actif', 'impaye', 'annule')),
  fin_essai timestamptz,
  fin_periode timestamptz,
  fournisseur text,          -- prestataire de paiement (choisi plus tard)
  ref_client text,
  ref_abonnement text,
  maj_le timestamptz not null default now()
);

-- Codes d'accès : rejoindre une entreprise existante (accès offert In'pact, invitations).
create table public.codes_acces (
  code text primary key,
  entreprise_id uuid not null references public.entreprises on delete cascade,
  role text not null default 'admin' check (role in ('proprietaire', 'admin')),
  utilisations_max int not null default 1,
  utilisations int not null default 0,
  expire_le timestamptz,
  cree_le timestamptz not null default now()
);

-- ---------------------------------------------------------------- métier
create table public.dechetteries (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises on delete cascade,
  nom text not null, adr text not null default '', cp text not null default '', ville text not null default '',
  tel text not null default '', horaires text not null default '', infos text not null default '',
  lat double precision, lon double precision,
  cree_le timestamptz not null default now()
);

create table public.fiches (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises on delete cascade,
  nom text not null default '', prenom text not null default '', tel text not null default '', email text not null default '',
  adr text not null default '', cp text not null default '', ville text not null default '',
  infos text not null default '',            -- visible par le chauffeur
  notes text not null default '',            -- interne, jamais envoyé au chauffeur
  dech uuid references public.dechetteries on delete set null,
  lat double precision, lon double precision,
  cree timestamptz not null default now()
);
create index on public.fiches (entreprise_id);

create table public.chauffeurs (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises on delete cascade,
  nom text not null, tel text not null default '',
  code text not null check (code ~ '^[0-9]{4,6}$'),
  echecs int not null default 0,
  bloque_jusqua timestamptz,
  cree_le timestamptz not null default now()
);

create table public.equipiers (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises on delete cascade,
  nom text not null, tel text not null default '',
  cree_le timestamptz not null default now()
);

create table public.camions (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises on delete cascade,
  nom text not null, descr text not null default '', immat text not null default '',
  cree_le timestamptz not null default now()
);

create table public.tournees (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises on delete cascade,
  date date,                                  -- null : pas encore planifiée
  chauffeur_id uuid references public.chauffeurs on delete set null,
  camion_id uuid references public.camions on delete set null,
  equipiers uuid[] not null default '{}',
  dechetterie_id uuid references public.dechetteries on delete set null,
  arrets uuid[] not null default '{}',        -- fiches, dans l'ordre de passage
  envoyee boolean not null default false,
  prog text not null default '' check (prog in ('', 'veille', 'jourj')),
  statuts jsonb not null default '{}',        -- { "<fiche>" | "D:<déchetterie>": "ok" | "ko" }
  etape int not null default 0,
  trace jsonb,                                -- tronçons routiers [{a, b, km, min, g}]
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index on public.tournees (entreprise_id, date);

create table public.chauffeur_sessions (
  jeton_hash text primary key,
  chauffeur_id uuid not null references public.chauffeurs on delete cascade,
  cree_le timestamptz not null default now(),
  expire_le timestamptz not null default now() + interval '120 days'
);

-- ---------------------------------------------------------------- droits
create or replace function public.est_membre(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membres where entreprise_id = e and user_id = auth.uid())
$$;

create or replace function public.acces_actif(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from abonnements a where a.entreprise_id = e and (
      a.offre = 'offert'
      or a.statut = 'actif'
      or (a.statut = 'essai' and a.fin_essai > now())
      or (a.statut = 'annule' and a.fin_periode > now())
    ))
$$;

alter table public.entreprises enable row level security;
alter table public.membres enable row level security;
alter table public.abonnements enable row level security;
alter table public.codes_acces enable row level security;
alter table public.dechetteries enable row level security;
alter table public.fiches enable row level security;
alter table public.chauffeurs enable row level security;
alter table public.equipiers enable row level security;
alter table public.camions enable row level security;
alter table public.tournees enable row level security;
alter table public.chauffeur_sessions enable row level security;

create policy lire on public.entreprises for select to authenticated using (est_membre(id));
create policy modifier on public.entreprises for update to authenticated using (est_membre(id)) with check (est_membre(id));
create policy lire on public.membres for select to authenticated using (est_membre(entreprise_id));
create policy lire on public.abonnements for select to authenticated using (est_membre(entreprise_id));

-- Lecture toujours permise (export même sans abonnement), écriture si l'accès est actif.
do $$
declare t text;
begin
  foreach t in array array['dechetteries', 'fiches', 'chauffeurs', 'equipiers', 'camions', 'tournees'] loop
    execute format('create policy lire on public.%I for select to authenticated using (est_membre(entreprise_id))', t);
    execute format('create policy ajouter on public.%I for insert to authenticated with check (est_membre(entreprise_id) and acces_actif(entreprise_id))', t);
    execute format('create policy modifier on public.%I for update to authenticated using (est_membre(entreprise_id)) with check (est_membre(entreprise_id) and acces_actif(entreprise_id))', t);
    execute format('create policy supprimer on public.%I for delete to authenticated using (est_membre(entreprise_id) and acces_actif(entreprise_id))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant select, update on public.entreprises to authenticated;
grant select on public.membres, public.abonnements to authenticated;
-- Le code chauffeur et l'entreprise ne se changent pas par une simple mise à jour.
revoke update on public.entreprises from authenticated;
grant update (nom, depot_adresse, depot_lat, depot_lon, vehicule) on public.entreprises to authenticated;
revoke update on public.chauffeurs from authenticated;
grant update (nom, tel, code) on public.chauffeurs to authenticated;

-- Une fiche supprimée sort des tournées.
create or replace function public.fiche_retiree() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update tournees set arrets = array_remove(arrets, old.id), statuts = statuts - old.id::text, maj_le = now()
   where entreprise_id = old.entreprise_id and old.id = any(arrets);
  return old;
end $$;
create trigger fiche_retiree after delete on public.fiches for each row execute function public.fiche_retiree();

create or replace function public.equipier_retire() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update tournees set equipiers = array_remove(equipiers, old.id) where entreprise_id = old.entreprise_id and old.id = any(equipiers);
  return old;
end $$;
create trigger equipier_retire after delete on public.equipiers for each row execute function public.equipier_retire();

create or replace function public.maj_le() returns trigger language plpgsql as $$
begin new.maj_le = now(); return new; end $$;
create trigger maj_le before update on public.tournees for each row execute function public.maj_le();

-- ---------------------------------------------------------------- compte
create or replace function public.code_entreprise(p_nom text) returns text
language plpgsql volatile set search_path = public as $$
declare base text; c text;
begin
  base := upper(left(regexp_replace(translate(p_nom, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ''', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC'), '[^A-Za-z0-9]', '', 'g'), 8));
  if base = '' then base := 'EQUIPE'; end if;
  loop
    c := base || '-' || lpad((floor(random() * 1000))::int::text, 3, '0');
    exit when not exists (select 1 from entreprises where code = c);
  end loop;
  return c;
end $$;

-- Crée l'entreprise de l'utilisateur connecté, avec 14 jours d'essai.
create or replace function public.creer_entreprise(p_nom text, p_depot_adresse text default '', p_lat double precision default null, p_lon double precision default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare e uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if exists (select 1 from membres where user_id = auth.uid()) then raise exception 'Ce compte appartient déjà à une entreprise'; end if;
  insert into entreprises (nom, code, depot_adresse, depot_lat, depot_lon)
    values (trim(p_nom), code_entreprise(p_nom), coalesce(p_depot_adresse, ''), p_lat, p_lon) returning id into e;
  insert into membres (entreprise_id, user_id, role) values (e, auth.uid(), 'proprietaire');
  insert into abonnements (entreprise_id, offre, statut, fin_essai) values (e, 'essai', 'essai', now() + interval '14 days');
  return e;
end $$;

-- Rejoint une entreprise avec un code d'accès (ex. accès offert à In'pact).
create or replace function public.utiliser_code_acces(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c codes_acces;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if exists (select 1 from membres where user_id = auth.uid()) then raise exception 'Ce compte appartient déjà à une entreprise'; end if;
  select * into c from codes_acces where code = upper(trim(p_code)) for update;
  if not found or c.utilisations >= c.utilisations_max or (c.expire_le is not null and c.expire_le < now()) then
    raise exception 'Code d''accès invalide ou déjà utilisé';
  end if;
  update codes_acces set utilisations = utilisations + 1 where code = c.code;
  insert into membres (entreprise_id, user_id, role) values (c.entreprise_id, auth.uid(), c.role);
  return c.entreprise_id;
end $$;

-- Invite un autre administrateur : renvoie un code à usage unique valable 7 jours.
create or replace function public.inviter_admin(p_entreprise uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not est_membre(p_entreprise) then raise exception 'Accès refusé'; end if;
  c := 'INV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into codes_acces (code, entreprise_id, role, expire_le) values (c, p_entreprise, 'admin', now() + interval '7 days');
  return c;
end $$;

create or replace function public.mon_compte() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'entreprise', to_jsonb(e),
    'role', m.role,
    'abonnement', to_jsonb(a),
    'acces', acces_actif(e.id),
    'membres', (select count(*) from membres x where x.entreprise_id = e.id))
  from membres m join entreprises e on e.id = m.entreprise_id left join abonnements a on a.entreprise_id = e.id
  where m.user_id = auth.uid()
  limit 1
$$;

-- ---------------------------------------------------------------- chauffeurs
-- Une tournée apparaît chez le chauffeur quand elle est envoyée, ou à l'heure programmée.
create or replace function public.tournee_visible(t public.tournees) returns boolean
language sql stable as $$
  select t.date is not null and (
    t.envoyee
    or (t.prog = 'veille' and now() >= ((t.date - 1)::timestamp + time '18:00') at time zone 'Europe/Paris')
    or (t.prog = 'jourj' and now() >= (t.date::timestamp + time '06:00') at time zone 'Europe/Paris'))
$$;

create or replace function public.chauffeur_noms(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nom', c.nom) order by c.nom), '[]'::jsonb)
  from chauffeurs c join entreprises e on e.id = c.entreprise_id
  where e.code = upper(trim(p_code))
$$;

create or replace function public.chauffeur_connexion(p_code_entreprise text, p_chauffeur uuid, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare c chauffeurs; j text;
begin
  select c2.* into c from chauffeurs c2 join entreprises e on e.id = c2.entreprise_id
   where c2.id = p_chauffeur and e.code = upper(trim(p_code_entreprise)) for update of c2;
  if not found then raise exception 'Chauffeur inconnu'; end if;
  if c.bloque_jusqua is not null and c.bloque_jusqua > now() then
    raise exception 'Trop d''essais. Réessayez dans quelques minutes';
  end if;
  if c.code <> p_code then
    update chauffeurs set echecs = echecs + 1,
      bloque_jusqua = case when echecs + 1 >= 5 then now() + interval '15 minutes' else null end
     where id = c.id;
    return null;
  end if;
  update chauffeurs set echecs = 0, bloque_jusqua = null where id = c.id;
  j := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into chauffeur_sessions (jeton_hash, chauffeur_id) values (encode(sha256(convert_to(j, 'UTF8')), 'hex'), c.id);
  delete from chauffeur_sessions where chauffeur_id = c.id and expire_le < now();
  return j;
end $$;

create or replace function public.chauffeur_par_jeton(p_jeton text) returns public.chauffeurs
language sql stable security definer set search_path = public as $$
  select c.* from chauffeur_sessions s join chauffeurs c on c.id = s.chauffeur_id
   where s.jeton_hash = encode(sha256(convert_to(coalesce(p_jeton, ''), 'UTF8')), 'hex') and s.expire_le > now()
$$;

create or replace function public.chauffeur_deconnexion(p_jeton text) returns void
language sql security definer set search_path = public as $$
  delete from chauffeur_sessions where jeton_hash = encode(sha256(convert_to(coalesce(p_jeton, ''), 'UTF8')), 'hex')
$$;

-- Les tournées du chauffeur, avec seulement ce dont il a besoin (jamais les notes internes ni les e-mails).
create or replace function public.chauffeur_tournees(p_jeton text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c chauffeurs;
begin
  c := chauffeur_par_jeton(p_jeton);
  if c.id is null then raise exception 'Session expirée' using errcode = '28000'; end if;
  return jsonb_build_object(
    'chauffeur', jsonb_build_object('id', c.id, 'nom', c.nom),
    'entreprise', (select jsonb_build_object('nom', e.nom, 'depot', jsonb_build_object('adr', e.depot_adresse, 'lat', e.depot_lat, 'lon', e.depot_lon)) from entreprises e where e.id = c.entreprise_id),
    'tournees', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'date', t.date, 'envoyee', true, 'statuts', t.statuts, 'etape', t.etape, 'trace', t.trace,
        'camion', (select jsonb_build_object('nom', k.nom, 'descr', k.descr) from camions k where k.id = t.camion_id),
        'equipiers', (select coalesce(jsonb_agg(q.nom order by array_position(t.equipiers, q.id)), '[]') from equipiers q where q.id = any(t.equipiers)),
        'dech', (select jsonb_build_object('id', d.id, 'nom', d.nom, 'adr', d.adr, 'cp', d.cp, 'ville', d.ville, 'tel', d.tel,
                   'horaires', d.horaires, 'infos', d.infos, 'lat', d.lat, 'lon', d.lon) from dechetteries d where d.id = t.dechetterie_id),
        'arrets', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nom', f.nom, 'prenom', f.prenom, 'tel', f.tel,
                     'adr', f.adr, 'cp', f.cp, 'ville', f.ville, 'infos', f.infos, 'lat', f.lat, 'lon', f.lon) order by a.n), '[]')
                   from unnest(t.arrets) with ordinality a(id, n) join fiches f on f.id = a.id)
      ) order by t.date)
      from tournees t
      where t.chauffeur_id = c.id and tournee_visible(t) and t.date >= current_date - 30), '[]'::jsonb));
end $$;

create or replace function public.chauffeur_marquer(p_jeton text, p_tournee uuid, p_arret text, p_valeur text, p_etape int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c chauffeurs; t tournees;
begin
  c := chauffeur_par_jeton(p_jeton);
  if c.id is null then raise exception 'Session expirée' using errcode = '28000'; end if;
  select * into t from tournees where id = p_tournee and chauffeur_id = c.id for update;
  if not found or not tournee_visible(t) then raise exception 'Tournée introuvable'; end if;
  if p_arret is not null then
    if not (p_arret = any(select x::text from unnest(t.arrets) x) or p_arret = 'D:' || t.dechetterie_id::text) then
      raise exception 'Arrêt inconnu';
    end if;
    if p_valeur in ('ok', 'ko') then
      update tournees set statuts = statuts || jsonb_build_object(p_arret, p_valeur) where id = t.id;
    else
      update tournees set statuts = statuts - p_arret where id = t.id;
    end if;
  end if;
  if p_etape is not null then update tournees set etape = greatest(0, p_etape) where id = t.id; end if;
  return (select statuts from tournees where id = t.id);
end $$;

-- ---------------------------------------------------------------- exécution
revoke all on function public.creer_entreprise, public.utiliser_code_acces, public.inviter_admin, public.mon_compte from public, anon;
grant execute on function public.creer_entreprise, public.utiliser_code_acces, public.inviter_admin, public.mon_compte to authenticated;
revoke all on function public.chauffeur_par_jeton, public.code_entreprise from public, anon, authenticated;
grant execute on function public.chauffeur_noms, public.chauffeur_connexion, public.chauffeur_deconnexion, public.chauffeur_tournees, public.chauffeur_marquer to anon, authenticated;
