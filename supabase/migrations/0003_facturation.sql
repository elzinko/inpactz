-- Appelée par le webhook du prestataire de paiement, avec la clé service uniquement.
create or replace function public.activer_abonnement(
  p_entreprise uuid, p_statut text, p_fournisseur text, p_ref_client text default null,
  p_ref_abonnement text default null, p_fin_periode timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_statut not in ('actif', 'impaye', 'annule') then raise exception 'statut invalide'; end if;
  update abonnements set
    offre = case when offre = 'offert' then 'offert' else 'pro' end,
    statut = p_statut, fournisseur = p_fournisseur,
    ref_client = coalesce(p_ref_client, ref_client), ref_abonnement = coalesce(p_ref_abonnement, ref_abonnement),
    fin_periode = coalesce(p_fin_periode, fin_periode), maj_le = now()
  where entreprise_id = p_entreprise;
  if not found then raise exception 'entreprise inconnue'; end if;
end $$;
revoke all on function public.activer_abonnement from public, anon, authenticated;
do $$ begin
  grant execute on function public.activer_abonnement(uuid, text, text, text, text, timestamptz) to service_role;
exception when undefined_object then null; end $$;
