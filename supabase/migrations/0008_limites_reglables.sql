-- Limites de chauffeurs et de camions réglables sans toucher au code.
-- Valeurs par défaut dans la table « reglages » (modifiable dans Supabase > Table Editor),
-- et exception possible par entreprise (colonnes max_chauffeurs / max_camions, vides = défaut).
-- La base reste seule juge : le site est statique, une limite côté navigateur se contourne.

create table if not exists public.reglages (
  cle text primary key,
  valeur integer not null check (valeur >= 0),
  description text not null default ''
);
insert into public.reglages (cle, valeur, description) values
  ('max_chauffeurs', 5, 'Chauffeurs par entreprise (essai, abonnement, accès offert)'),
  ('max_camions', 5, 'Camions par entreprise (essai, abonnement, accès offert)')
on conflict (cle) do nothing;
alter table public.reglages enable row level security;
revoke all on public.reglages from public, anon, authenticated;

alter table public.entreprises add column if not exists max_chauffeurs integer check (max_chauffeurs >= 0);
alter table public.entreprises add column if not exists max_camions integer check (max_camions >= 0);

create or replace function public.limite_chauffeurs(e uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select max_chauffeurs from entreprises where id = e),
                  (select valeur from reglages where cle = 'max_chauffeurs'), 5)
$$;

create or replace function public.limite_camions(e uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select max_camions from entreprises where id = e),
                  (select valeur from reglages where cle = 'max_camions'), 5)
$$;
