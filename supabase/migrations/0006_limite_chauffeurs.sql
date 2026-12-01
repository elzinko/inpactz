-- Limite de 5 chauffeurs par entreprise (essai, abonnement ou accès offert).
-- Pas de formule gratuite : à la fin de l'essai sans abonnement, les données restent
-- consultables mais ne sont plus modifiables (acces_actif, inchangé).

create or replace function public.limite_chauffeurs(e uuid) returns int
language sql stable security definer set search_path = public as $$
  select 5
$$;

-- Seuls les premiers chauffeurs créés, dans la limite, peuvent se connecter.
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
    raise exception 'Limite de % chauffeur% atteinte', l, case when l > 1 then 's' else '' end
      using errcode = 'P0001';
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

-- Une session ouverte cesse de fonctionner si le chauffeur sort de la limite.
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
    'limite_chauffeurs', limite_chauffeurs(e.id),
    'membres', (select count(*) from membres x where x.entreprise_id = e.id))
  from membres m join entreprises e on e.id = m.entreprise_id left join abonnements a on a.entreprise_id = e.id
  where m.user_id = auth.uid()
  limit 1
$$;

revoke all on function public.chauffeur_limite(), public.chauffeur_par_jeton(text),
  public.chauffeur_actif(public.chauffeurs) from public, anon, authenticated;
revoke all on function public.limite_chauffeurs(uuid) from public, anon;
grant execute on function public.limite_chauffeurs(uuid) to authenticated;
grant execute on function public.chauffeur_noms(text), public.chauffeur_connexion(text, uuid, text) to anon, authenticated;
