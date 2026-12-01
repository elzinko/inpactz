-- Formules : gratuite pour 1 chauffeur, sans limite de durée ; abonnement (ou essai, ou accès
-- offert) jusqu'à 5 chauffeurs. Les données restent modifiables dans les deux cas.

-- Ancien acces_actif : vrai pendant l'essai, l'abonnement payé ou un accès offert.
create or replace function public.formule_pro(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from abonnements a where a.entreprise_id = e and (
      a.offre = 'offert'
      or a.statut = 'actif'
      or (a.statut = 'essai' and a.fin_essai > now())
      or (a.statut = 'annule' and a.fin_periode > now())
    ))
$$;

-- Toute entreprise inscrite garde l'accès (formule gratuite au minimum).
create or replace function public.acces_actif(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from abonnements a where a.entreprise_id = e)
$$;

create or replace function public.limite_chauffeurs(e uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when formule_pro(e) then 5 else 1 end
$$;

-- Les premiers chauffeurs créés, dans la limite de la formule, peuvent se connecter.
create or replace function public.chauffeur_actif(c public.chauffeurs) returns boolean
language sql stable security definer set search_path = public as $$
  select (select count(*) from chauffeurs x where x.entreprise_id = c.entreprise_id
           and (x.cree_le, x.id) < (c.cree_le, c.id)) < limite_chauffeurs(c.entreprise_id)
$$;

create or replace function public.chauffeur_limite() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; l int;
begin
  perform 1 from entreprises where id = new.entreprise_id for update;
  select count(*) into n from chauffeurs where entreprise_id = new.entreprise_id;
  l := limite_chauffeurs(new.entreprise_id);
  if n >= l then
    raise exception 'Limite de % chauffeur% atteinte pour votre formule', l, case when l > 1 then 's' else '' end
      using errcode = 'P0001', hint = case when l = 1 then 'abonnement' else 'maximum' end;
  end if;
  return new;
end $$;
drop trigger if exists chauffeur_limite on public.chauffeurs;
create trigger chauffeur_limite before insert on public.chauffeurs
  for each row execute function public.chauffeur_limite();

create or replace function public.chauffeur_noms(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nom', c.nom) order by c.nom), '[]'::jsonb)
  from chauffeurs c join entreprises e on e.id = c.entreprise_id
  where e.code = upper(trim(p_code)) and chauffeur_actif(c)
$$;

create or replace function public.chauffeur_connexion(p_code_entreprise text, p_chauffeur uuid, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare c chauffeurs; j text;
begin
  select c2.* into c from chauffeurs c2 join entreprises e on e.id = c2.entreprise_id
   where c2.id = p_chauffeur and e.code = upper(trim(p_code_entreprise)) for update of c2;
  if not found or not chauffeur_actif(c) then raise exception 'Chauffeur inconnu'; end if;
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

-- Une session ouverte cesse de fonctionner si le chauffeur sort de la limite (fin d'abonnement).
create or replace function public.chauffeur_par_jeton(p_jeton text) returns public.chauffeurs
language sql stable security definer set search_path = public as $$
  select c.* from chauffeur_sessions s join chauffeurs c on c.id = s.chauffeur_id
   where s.jeton_hash = encode(sha256(convert_to(coalesce(p_jeton, ''), 'UTF8')), 'hex') and s.expire_le > now()
     and chauffeur_actif(c)
$$;

create or replace function public.mon_compte() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'entreprise', to_jsonb(e),
    'role', m.role,
    'abonnement', to_jsonb(a),
    'acces', acces_actif(e.id),
    'pro', formule_pro(e.id),
    'limite_chauffeurs', limite_chauffeurs(e.id),
    'membres', (select count(*) from membres x where x.entreprise_id = e.id))
  from membres m join entreprises e on e.id = m.entreprise_id left join abonnements a on a.entreprise_id = e.id
  where m.user_id = auth.uid()
  limit 1
$$;

-- Conservation : une entreprise en formule gratuite dont aucun administrateur ne s'est connecté
-- depuis 6 mois (et sans abonnement depuis 6 mois) est effacée. Jamais un accès offert.
create or replace function public.purger_donnees() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_ent int; n_users int; n_sess int; n_codes int;
begin
  with fin as (
    select a.entreprise_id
      from abonnements a
     where a.offre <> 'offert'
       and not formule_pro(a.entreprise_id)
       and greatest(coalesce(a.fin_periode, '-infinity'), coalesce(a.fin_essai, '-infinity'), a.maj_le) < now() - interval '6 months'
       and not exists (
         select 1 from membres m join auth.users u on u.id = m.user_id
          where m.entreprise_id = a.entreprise_id
            and coalesce(u.last_sign_in_at, u.created_at) >= now() - interval '6 months')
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

revoke all on function public.purger_donnees(), public.chauffeur_limite(), public.chauffeur_par_jeton(text),
  public.chauffeur_actif(public.chauffeurs) from public, anon, authenticated;
revoke all on function public.formule_pro(uuid), public.limite_chauffeurs(uuid) from public, anon;
grant execute on function public.formule_pro(uuid), public.limite_chauffeurs(uuid) to authenticated;
grant execute on function public.chauffeur_noms(text), public.chauffeur_connexion(text, uuid, text) to anon, authenticated;
