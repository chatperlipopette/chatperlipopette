-- Stock des jeux : quantité gérée depuis l'administration, indépendante de Google Sheets.
create table if not exists public.catalogue_game_stock (
  game_code text primary key,
  game_name text not null,
  quantity integer not null default 1 check (quantity >= 0),
  updated_at timestamptz not null default now()
);

alter table public.catalogue_game_stock enable row level security;
-- Les lectures/écritures passent exclusivement par les routes serveur avec la clé service_role.
