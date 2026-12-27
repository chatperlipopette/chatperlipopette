-- Suivi fiable des acomptes, remboursements et soldes SumUp.
-- À exécuter dans Supabase SQL Editor après les migrations de réservation existantes.
alter table public.game_reservations
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_amount numeric(10,2),
  add column if not exists payment_currency text not null default 'EUR',
  add column if not exists payment_transaction_id text,
  add column if not exists refund_status text not null default 'not_requested',
  add column if not exists refund_requested_at timestamptz,
  add column if not exists refund_completed_at timestamptz,
  add column if not exists refund_error text,
  add column if not exists balance_checkout_id text,
  add column if not exists balance_payment_url text,
  add column if not exists balance_payment_reference text,
  add column if not exists balance_amount numeric(10,2),
  add column if not exists balance_paid_at timestamptz;

create index if not exists game_reservations_payment_reference_idx
  on public.game_reservations (payment_reference);

create index if not exists game_reservations_payment_transaction_idx
  on public.game_reservations (payment_transaction_id);

create index if not exists game_reservations_refund_status_idx
  on public.game_reservations (refund_status);
