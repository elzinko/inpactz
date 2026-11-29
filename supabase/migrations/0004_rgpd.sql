-- Durées de conservation (RGPD, article 5.1.e). Exécutée chaque nuit par pg_cron.
--   * Entreprise sans accès depuis 6 mois (essai fini, abonnement résilié ou impayé) :
--     l'entreprise et toutes ses données sont effacées. Jamais un accès offert.
--   * Compte administrateur sans entreprise et sans connexion depuis 6 mois : effacé.
--   * Sessions chauffeur expirées, codes d'invitation expirés depuis 30 jours : effacés.
-- Les factures restent chez le prestataire de paiement (obligation comptable de 10 ans).
create or replace function public.purger_donnees() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_ent int; n_users int; n_sess int; n_codes int;
begin
  with fin as (
    select a.entreprise_id
      from abonnements a
     where a.offre <> 'offert'
       and not acces_actif(a.entreprise_id)
       and greatest(coalesce(a.fin_periode, '-infinity'), coalesce(a.fin_essai, '-infinity'), a.maj_le) < now() - interval '6 months'
  ), x as (delete from entreprises e using fin where e.id = fin.entreprise_id returning 1)
  select count(*) into n_ent from x;

  with x as (
    delete from auth.users u
     where not exists (select 1 from membres m where m.user_id = u.id)
       and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '6 months'
    returning 1)
  select count(*) into n_users from x;

  with x as (delete from chauffeur_sessions where expire_le < now() returning 1) select count(*) into n_sess from x;
  with x as (delete from codes_acces where expire_le < now() - interval '30 days' returning 1) select count(*) into n_codes from x;

  return jsonb_build_object('entreprises', n_ent, 'comptes', n_users, 'sessions', n_sess, 'codes', n_codes);
end $$;
revoke all on function public.purger_donnees() from public, anon, authenticated;

-- Planification (Supabase : extension pg_cron). Ignorée là où pg_cron n'existe pas (tests locaux).
do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'purger-donnees';
  perform cron.schedule('purger-donnees', '17 3 * * *', 'select public.purger_donnees()');
exception when others then raise notice 'pg_cron indisponible : purge à lancer à la main (%).', sqlerrm;
end $$;
