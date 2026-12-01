-- Durcissement suite aux avis de sécurité Supabase.
-- Fonctions internes : search_path fixé.
alter function public.tournee_visible(public.tournees) set search_path = public;
alter function public.maj_le() set search_path = public;

-- Fonctions de trigger et d'aide : pas appelables par l'API.
revoke all on function public.fiche_retiree(), public.equipier_retire(), public.maj_le(),
  public.tournee_visible(public.tournees) from public, anon, authenticated;
-- est_membre et acces_actif servent aux règles d'accès des administrateurs connectés :
-- retirées aux visiteurs anonymes seulement.
revoke all on function public.est_membre(uuid), public.acces_actif(uuid) from public, anon;
grant execute on function public.est_membre(uuid), public.acces_actif(uuid) to authenticated;

-- Les visiteurs anonymes (appli chauffeur) ne passent que par les fonctions chauffeur_*.
revoke all on all tables in schema public from anon;
