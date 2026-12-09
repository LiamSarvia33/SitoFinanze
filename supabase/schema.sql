-- SitoFinanze - Schema PostgreSQL per Supabase
-- Esegui questo script nel SQL Editor di Supabase (una sola volta).
-- Tutte le tabelle hanno Row Level Security (RLS) abilitata senza policy pubbliche:
-- solo il backend Next.js autenticato tramite SUPABASE_SERVICE_ROLE_KEY puo' leggere/scrivere.

create extension if not exists "pgcrypto";

-- 1. Conti (es. Conto bancario / Satispay, Contanti, Carta)
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  type text not null check (type in ('bank', 'cash', 'card', 'other')) default 'bank',
  initial_balance numeric(12, 2) not null default 0,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Categorie di spesa ed entrata
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('expense', 'income')),
  color text not null default '#64748b',
  monthly_budget numeric(12, 2),
  created_at timestamptz not null default now(),
  unique (name, type)
);

-- 3. Transazioni (entrate e uscite)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  type text not null check (type in ('expense', 'income')),
  amount numeric(12, 2) not null check (amount > 0),
  account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  description text not null default '',
  is_recurring boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_date on public.transactions (date desc);
create index if not exists idx_transactions_type_date on public.transactions (type, date desc);
create index if not exists idx_transactions_category on public.transactions (category_id);

-- 4. Regole per spese/entrate ricorrenti (abbonamenti, affitto, ecc.)
create table if not exists public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('expense', 'income')) default 'expense',
  amount numeric(12, 2) not null check (amount > 0),
  account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  frequency text not null check (frequency in ('weekly', 'biweekly', 'monthly', 'yearly')) default 'monthly',
  day_of_month integer check (day_of_month between 1 and 31),
  next_run_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 5. Portafoglio investimenti e PAC (es. Trade Republic)
create table if not exists public.investment_positions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  ticker text not null default '',
  isin text not null default '',
  asset_type text not null check (asset_type in ('etf', 'stock', 'bond', 'crypto', 'other')) default 'etf',
  shares numeric(16, 6) not null default 0 check (shares >= 0),
  avg_price numeric(14, 4) not null default 0 check (avg_price >= 0),
  manual_price numeric(14, 4),
  currency text not null default 'EUR',
  has_pac boolean not null default false,
  pac_amount numeric(12, 2),
  pac_frequency text check (pac_frequency in ('weekly', 'twice_monthly', 'monthly', 'quarterly')),
  pac_next_date date,
  color text not null default '#0f172a',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Storico versamenti / acquisti per posizione
create table if not exists public.investment_contributions (
  id uuid primary key default gen_random_uuid(),
  position_id uuid not null references public.investment_positions(id) on delete cascade,
  date date not null default current_date,
  amount numeric(12, 2) not null check (amount > 0),
  shares numeric(16, 6) not null check (shares > 0),
  price_per_share numeric(14, 4) not null check (price_per_share > 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_investment_contributions_pos on public.investment_contributions (position_id, date desc);

-- 7. Impostazioni generali (es. liquidita' Trade Republic, budget mensile totale)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Abilita RLS su tutte le tabelle (nessuna policy per anon/authenticated = blocco totale pubblico)
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.recurring_rules enable row level security;
alter table public.investment_positions enable row level security;
alter table public.investment_contributions enable row level security;
alter table public.app_settings enable row level security;

-- Dati iniziali generici (conti e categorie di base, nessun dato personale)
insert into public.accounts (name, type, is_default) values
  ('Conto', 'bank', true),
  ('Contanti', 'cash', false)
on conflict (name) do nothing;

insert into public.categories (name, type, color) values
  ('Alimentari', 'expense', '#10b981'),
  ('Ristorazione', 'expense', '#f59e0b'),
  ('Trasporti', 'expense', '#3b82f6'),
  ('Abbonamenti', 'expense', '#6366f1'),
  ('Intrattenimento', 'expense', '#ec4899'),
  ('Salute', 'expense', '#ef4444'),
  ('Sport', 'expense', '#14b8a6'),
  ('Skincare', 'expense', '#6db89b'),
  ('Shopping', 'expense', '#8b5cf6'),
  ('Altro', 'expense', '#64748b'),
  ('Osteria', 'income', '#10b981'),
  ('Lavoro', 'income', '#14b8a6'),
  ('Regali', 'income', '#3b82f6'),
  ('Altro', 'income', '#64748b')
on conflict (name, type) do nothing;

insert into public.app_settings (key, value) values
  ('tr_cash_balance', '{"amount": 0, "currency": "EUR"}'::jsonb),
  ('monthly_budget', '{"amount": 0}'::jsonb)
on conflict (key) do nothing;

-- Permessi espliciti per service_role (necessari sui progetti Supabase recenti)
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
