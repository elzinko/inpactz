-- Import de fiches en deux temps : le téléphone envoie les photos et PDF (rapide), puis n'importe quel Itinerez ouvert
-- de l'entreprise (ordinateur du bureau, ou le téléphone revenu sur la page) les lit et remplit la tournée.
-- La lecture (OCR Tesseract) reste dans le navigateur : les fonctions serveur Supabase sont limitées à 2 s de calcul.
-- Script rejouable sans risque.

-- Dossier de stockage privé : un sous-dossier par entreprise (« <entreprise_id>/<tournée>/<fichier> »).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imports', 'imports', false, 20971520, array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do nothing;

create or replace function public.dossier_entreprise(p_chemin text) returns uuid
language sql immutable as $$
  select case when split_part(p_chemin, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_chemin, '/', 1)::uuid end
$$;

drop policy if exists imports_lire on storage.objects;
drop policy if exists imports_ajouter on storage.objects;
drop policy if exists imports_supprimer on storage.objects;
create policy imports_lire on storage.objects for select to authenticated
  using (bucket_id = 'imports' and public.est_membre(public.dossier_entreprise(name)));
create policy imports_ajouter on storage.objects for insert to authenticated
  with check (bucket_id = 'imports' and public.est_membre(public.dossier_entreprise(name)) and public.acces_actif(public.dossier_entreprise(name)));
create policy imports_supprimer on storage.objects for delete to authenticated
  using (bucket_id = 'imports' and public.est_membre(public.dossier_entreprise(name)));

-- File d'attente des fichiers à lire.
create table if not exists public.import_fichiers (
  id uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null references public.entreprises on delete cascade,
  tournee_id uuid references public.tournees on delete cascade,
  chemin text not null,
  nom text not null default '',
  type text not null default '',
  etat text not null default 'attente' check (etat in ('attente', 'lecture', 'fait', 'erreur')),
  pris_le timestamptz,
  essais int not null default 0,
  erreur text not null default '',
  cree_le timestamptz not null default now()
);
create index if not exists import_fichiers_attente on public.import_fichiers (entreprise_id, etat, cree_le);
alter table public.import_fichiers enable row level security;
grant select, insert, update, delete on public.import_fichiers to authenticated;
drop policy if exists lire on public.import_fichiers;
drop policy if exists ajouter on public.import_fichiers;
drop policy if exists modifier on public.import_fichiers;
drop policy if exists supprimer on public.import_fichiers;
create policy lire on public.import_fichiers for select to authenticated using (est_membre(entreprise_id));
create policy ajouter on public.import_fichiers for insert to authenticated with check (est_membre(entreprise_id) and acces_actif(entreprise_id));
create policy modifier on public.import_fichiers for update to authenticated using (est_membre(entreprise_id)) with check (est_membre(entreprise_id) and acces_actif(entreprise_id));
create policy supprimer on public.import_fichiers for delete to authenticated using (est_membre(entreprise_id));

alter table public.tournees add column if not exists import jsonb;

/** Réserve le prochain fichier à lire (un seul lecteur à la fois ; repris si un lecteur s'arrête plus de 3 min). */
create or replace function public.prendre_fichier(p_entreprise uuid) returns public.import_fichiers
language plpgsql set search_path = public as $$
declare f import_fichiers; n int; tot int;
begin
  update import_fichiers set etat = 'lecture', pris_le = now(), essais = essais + 1
  where id = (select id from import_fichiers
              where entreprise_id = p_entreprise and essais < 3
                and (etat = 'attente' or (etat = 'lecture' and pris_le < now() - interval '3 minutes'))
              order by cree_le limit 1 for update skip locked)
  returning * into f;
  if f.id is null then return null; end if;
  if f.tournee_id is not null then
    select count(*) filter (where etat in ('fait', 'erreur')), count(*) into n, tot from import_fichiers where tournee_id = f.tournee_id;
    update tournees set import = jsonb_build_object('etat', 'lecture', 'fait', n, 'total', tot, 'etape', 'Lecture de « ' || f.nom || ' »', 'maj', now())
    where id = f.tournee_id;
  end if;
  return f;
end $$;

/** Fichier lu : ajoute ses fiches à la tournée (sans doublon, dans l'ordre), met à jour l'avancement, nettoie à la fin. */
create or replace function public.fichier_lu(p_fichier uuid, p_fiches uuid[] default '{}', p_erreur text default '') returns jsonb
language plpgsql set search_path = public as $$
declare f import_fichiers; n int := 0; tot int := 0;
begin
  update import_fichiers set etat = case when coalesce(p_erreur, '') = '' then 'fait' else 'erreur' end, erreur = coalesce(p_erreur, '')
  where id = p_fichier returning * into f;
  if f.id is null then return null; end if;
  if f.tournee_id is not null then
    select count(*) filter (where etat in ('fait', 'erreur')), count(*) into n, tot from import_fichiers where tournee_id = f.tournee_id;
    update tournees t set
      arrets = t.arrets || coalesce((select array_agg(x order by o) from (
                 select distinct on (u.x) u.x, u.o from unnest(coalesce(p_fiches, '{}')) with ordinality u(x, o)
                 where not (u.x = any(t.arrets)) order by u.x, u.o) v), '{}'),
      import = case when n >= tot then null
                    else jsonb_build_object('etat', 'attente', 'fait', n, 'total', tot, 'etape', 'Lecture en attente', 'maj', now()) end
    where t.id = f.tournee_id;
    if n >= tot then delete from import_fichiers where tournee_id = f.tournee_id; end if;
  end if;
  return jsonb_build_object('fait', n, 'total', tot);
end $$;

revoke all on function public.prendre_fichier(uuid), public.fichier_lu(uuid, uuid[], text) from public, anon;
grant execute on function public.prendre_fichier(uuid), public.fichier_lu(uuid, uuid[], text) to authenticated;
