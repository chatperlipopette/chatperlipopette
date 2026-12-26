-- Accès privilégiés Chat'Perlipopette
-- À exécuter dans Supabase SQL Editor avant le déploiement de cette branche.
create table if not exists public.catalogue_access_roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null,
  can_view_unavailable boolean not null default false,
  can_request_unavailable boolean not null default false,
  created_at timestamptz not null default now(),
  constraint catalogue_access_roles_code_format check (code ~ '^[a-z0-9_-]{2,40}$')
);

create table if not exists public.customer_catalogue_access (
  email text primary key,
  role_id uuid not null references public.catalogue_access_roles(id) on delete restrict,
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint customer_catalogue_access_email_lower check (email = lower(email))
);

alter table public.catalogue_access_roles enable row level security;
alter table public.customer_catalogue_access enable row level security;
revoke all on public.catalogue_access_roles from anon, authenticated;
revoke all on public.customer_catalogue_access from anon, authenticated;

insert into public.catalogue_access_roles (code, label, can_view_unavailable, can_request_unavailable)
values
  ('fidele', 'Client fidèle', true, true),
  ('vip', 'VIP', true, true),
  ('partenaire', 'Partenaire', true, true)
on conflict (code) do nothing;

-- Les demandes privilégiées restent soumises à validation manuelle.
-- Elles ne doivent pas bloquer les autres demandes tant qu'elles sont en attente.
