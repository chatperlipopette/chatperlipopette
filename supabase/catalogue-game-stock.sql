-- Stock des jeux : quantité gérée depuis l'administration, indépendante de Google Sheets.
create table if not exists public.catalogue_game_stock (
  game_code text primary key,
  game_name text not null,
  quantity integer not null check (quantity >= 0),
  updated_at timestamptz not null default now()
);

alter table public.catalogue_game_stock alter column quantity drop default;

alter table public.catalogue_game_stock enable row level security;
-- Les lectures/écritures passent exclusivement par les routes serveur avec la clé service_role.


-- Informations de contact conservées avec la demande pour l'administration.
alter table public.game_reservations
  add column if not exists customer_name text,
  add column if not exists customer_phone text;

-- Les demandes privilégiées épuisées utilisent le statut waitlist.
-- La contrainte initiale de catalogue_disponibilite.sql ne l'autorisait pas.
alter table public.game_reservations
  drop constraint if exists game_reservations_status_valid;

alter table public.game_reservations
  add constraint game_reservations_status_valid
  check (status in ('pending', 'confirmed', 'cancelled', 'completed', 'waitlist'));

-- Création atomique des demandes : le verrouillage des lignes de stock empêche
-- deux clients de réserver simultanément le dernier exemplaire.
-- Supprime les deux signatures historiques possibles pour éviter qu'une surcharge
-- à six arguments reste prioritaire sur la fonction à sept arguments.
drop function if exists public.create_game_reservations(jsonb, date, date, text, text, text);
drop function if exists public.create_game_reservations(jsonb, date, date, text, text, text, boolean);

create or replace function public.create_game_reservations(
  p_items jsonb,
  p_date_debut date,
  p_date_retour date,
  p_customer_email text,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_allow_waitlist boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  v_code text;
  v_name text;
  v_quantity integer;
  v_reserved integer;
  v_ids jsonb := '[]'::jsonb;
  v_id bigint;
  v_waitlist boolean := false;
  v_item_waitlist boolean := false;
begin
  if p_date_debut is null or p_date_retour is null or p_date_retour <= p_date_debut then
    raise exception 'INVALID_DATES';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then
    raise exception 'INVALID_ITEMS';
  end if;

  -- Un jeu ne peut apparaître qu'une fois dans le panier.
  if (
    select count(*) <> count(distinct value->>'game_code')
    from jsonb_array_elements(p_items)
  ) then
    raise exception 'DUPLICATE_GAME';
  end if;

  -- Aucun stock n'est inventé : chaque jeu doit être configuré explicitement dans l'administration.
  if exists (
    select 1
    from jsonb_array_elements(p_items) requested
    where not exists (
      select 1 from public.catalogue_game_stock s
      where s.game_code = trim(coalesce(requested.value->>'game_code', ''))
    )
  ) then
    raise exception 'STOCK_NOT_CONFIGURED';
  end if;

  -- Verrouille les lignes dans un ordre stable pour éviter les courses concurrentes.
  perform 1
  from public.catalogue_game_stock s
  join (
    select value->>'game_code' as game_code
    from jsonb_array_elements(p_items)
  ) requested on requested.game_code = s.game_code
  order by s.game_code
  for update of s;

  -- Vérifie d'abord tout le panier, sans insérer de réservation partielle.
  for item in select value from jsonb_array_elements(p_items)
  loop
    v_code := trim(coalesce(item->>'game_code', ''));
    v_name := trim(coalesce(item->>'game_name', ''));
    if v_code = '' or v_name = '' then raise exception 'INVALID_GAME'; end if;

    select quantity into v_quantity
    from public.catalogue_game_stock
    where game_code = v_code;

    select count(*) into v_reserved
    from public.game_reservations r
    where r.game_code = v_code
      and r.status in ('pending', 'confirmed')
      and r.date_debut < p_date_retour
      and r.date_retour > p_date_debut;

    if v_quantity is null then raise exception 'STOCK_NOT_CONFIGURED:%', v_name; end if;
    if v_quantity <= v_reserved then
      if p_allow_waitlist then
        v_waitlist := true;
      else
        raise exception 'STOCK_UNAVAILABLE:%', v_name;
      end if;
    end if;
  end loop;

  -- Les jeux disponibles sont mis en attente et les jeux épuisés sont placés en liste d'attente.
  for item in select value from jsonb_array_elements(p_items)
  loop
    v_code := trim(item->>'game_code');
    select quantity into v_quantity from public.catalogue_game_stock where game_code = v_code;
    select count(*) into v_reserved
    from public.game_reservations r
    where r.game_code = v_code
      and r.status in ('pending', 'confirmed')
      and r.date_debut < p_date_retour
      and r.date_retour > p_date_debut;
    if v_quantity is null then raise exception 'STOCK_NOT_CONFIGURED:%', v_code; end if;
    v_item_waitlist := v_quantity <= v_reserved;

    insert into public.game_reservations (
      game_code, game_name, date_debut, date_retour, status,
      customer_email, customer_name, customer_phone
    ) values (
      v_code, trim(item->>'game_name'),
      p_date_debut, p_date_retour, case when v_item_waitlist then 'waitlist' else 'pending' end,
      lower(trim(p_customer_email)), nullif(trim(coalesce(p_customer_name, '')), ''),
      nullif(trim(coalesce(p_customer_phone, '')), '')
    )
    returning id into v_id;

    v_ids := v_ids || jsonb_build_array(v_id);
  end loop;

  return jsonb_build_object('success', true, 'reservation_ids', v_ids, 'waitlisted', v_waitlist);
end;
$$;

revoke all on function public.create_game_reservations(jsonb, date, date, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.create_game_reservations(jsonb, date, date, text, text, text, boolean) to service_role;


-- L'administrateur ne peut accepter une demande si le stock a été réduit
-- entre-temps sous le nombre de demandes/réservations qui occupent les exemplaires.
create or replace function public.confirm_game_reservation(p_reservation_id bigint)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_quantity integer;
  v_occupied integer;
  v_status text;
  v_date_debut date;
  v_date_retour date;
begin
  select game_code, status, date_debut, date_retour
  into v_code, v_status, v_date_debut, v_date_retour
  from public.game_reservations
  where id = p_reservation_id
  for update;

  if v_code is null then raise exception 'RESERVATION_NOT_FOUND'; end if;

  -- La confirmation est impossible tant que le stock réel n'a pas été saisi.
  select quantity into v_quantity
  from public.catalogue_game_stock
  where game_code = v_code
  for update;
  if not found then raise exception 'STOCK_NOT_CONFIGURED'; end if;

  select count(*) into v_occupied
  from public.game_reservations
  where game_code = v_code
    and status in ('pending', 'confirmed')
    and date_debut < v_date_retour
    and date_retour > v_date_debut;

  if (v_status = 'waitlist' and v_occupied >= v_quantity)
     or (v_status <> 'waitlist' and v_occupied > v_quantity) then
    raise exception 'STOCK_REDUCED_BELOW_RESERVED';
  end if;

  update public.game_reservations
  set status = 'confirmed'
  where id = p_reservation_id;

  return true;
end;
$$;

revoke all on function public.confirm_game_reservation(bigint) from public, anon, authenticated;
grant execute on function public.confirm_game_reservation(bigint) to service_role;
