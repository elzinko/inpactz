-- Limite de 5 camions par entreprise (essai, abonnement ou accès offert), comme pour les chauffeurs.
-- Remet aussi en place les règles sans formule gratuite, au cas où l'ancienne version
-- de 0006 (formule gratuite) aurait été passée : à la fin de l'essai sans abonnement,
-- les données restent consultables mais ne sont plus modifiables.

create or replace function public.limite_camions(e uuid) returns int
language sql stable security definer set search_path = public as $$
  select 5
$$;

create or replace function public.camion_limite() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; l int;
begin
  perform 1 from entreprises where id = new.entreprise_id for update;
  select count(*) into n from camions where entreprise_id = new.entreprise_id;
  l := limite_camions(new.entreprise_id);
  if n >= l then
    raise exception 'Limite de % camion% atteinte', l, case when l > 1 then 's' else '' end
      using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists camion_limite on public.camions;
create trigger camion_limite before insert on public.camions
  for each row execute function public.camion_limite();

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

drop function if exists public.formule_pro(uuid);

create or replace function public.mon_compte() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'entreprise', to_jsonb(e),
    'role', m.role,
    'abonnement', to_jsonb(a),
    'acces', acces_actif(e.id),
    'limite_chauffeurs', limite_chauffeurs(e.id),
    'limite_camions', limite_camions(e.id),
    'membres', (select count(*) from membres x where x.entreprise_id = e.id))
  from membres m join entreprises e on e.id = m.entreprise_id left join abonnements a on a.entreprise_id = e.id
  where m.user_id = auth.uid()
  limit 1
$$;

revoke all on function public.camion_limite(), public.purger_donnees() from public, anon, authenticated;
revoke all on function public.limite_camions(uuid), public.acces_actif(uuid) from public, anon;
grant execute on function public.limite_camions(uuid), public.acces_actif(uuid) to authenticated;
