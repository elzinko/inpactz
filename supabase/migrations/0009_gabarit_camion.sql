-- Gabarit (type, dimensions, poids) propre à chaque camion, pour l'itinéraire routier.
-- Reprend le gabarit unique de l'entreprise pour les camions existants.
alter table public.camions add column if not exists vehicule jsonb;
update public.camions c set vehicule = e.vehicule
  from public.entreprises e
 where e.id = c.entreprise_id and c.vehicule is null and e.vehicule is not null;
