-- Regroupe les lignes d'un même panier et conserve un seul lien de paiement.
alter table public.game_reservations
  add column if not exists reservation_group_id uuid,
  add column if not exists payment_url text,
  add column if not exists payment_checkout_id text,
  add column if not exists payment_reference text,
  add column if not exists payment_created_at timestamptz,
  add column if not exists reservation_partner_id text,
  add column if not exists reservation_partner_name text,
  add column if not exists reservation_partner_discount_type text,
  add column if not exists reservation_partner_discount_percent numeric,
  add column if not exists reservation_hunt_code text;

create index if not exists game_reservations_group_id_idx
  on public.game_reservations (reservation_group_id);

create index if not exists game_reservations_group_status_idx
  on public.game_reservations (reservation_group_id, status);
