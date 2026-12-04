-- État d'import d'une tournée créée depuis des photos ou PDF : visible tout de suite sur les autres appareils.
-- { "etat": "en_cours", "fait": 3, "total": 8, "etape": "Lecture de la photo", "maj": "<horodatage>" } ; null une fois l'import fini.
alter table public.tournees add column if not exists import jsonb;
