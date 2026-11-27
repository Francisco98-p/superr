-- Alertas de precio para Precios Super San Juan
-- Pegá esto en: Supabase → SQL Editor → New query → Run

create table if not exists public.alertas (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  ean text not null,
  product_name text not null,
  image text,
  precio_referencia numeric(12, 2) not null,
  store_referencia text,
  activa boolean not null default true,
  last_notified_at timestamptz,
  last_price numeric(12, 2),
  created_at timestamptz not null default now(),
  constraint alertas_email_ok check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint alertas_ean_ok check (ean ~ '^\d{8,14}$')
);

-- Un mismo email no pide dos veces el mismo producto activo
create unique index if not exists alertas_email_ean_activa
  on public.alertas (lower(email), ean)
  where activa;

create index if not exists alertas_activas_idx on public.alertas (activa) where activa;

alter table public.alertas enable row level security;

-- Nadie escribe ni lee desde el navegador: solo el backend con service_role
drop policy if exists "no public access" on public.alertas;

-- (Sin policies de SELECT/INSERT/UPDATE para anon/authenticated = denegado por defecto con RLS)
