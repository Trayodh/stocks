-- ══════════════════════════════════════════════════════════════
-- NSM Pro — Supabase Schema (idempotent — safe to run multiple times)
-- Run this in: Supabase Dashboard → SQL Editor → New Query
-- ══════════════════════════════════════════════════════════════

-- ── 1. Profiles ───────────────────────────────────────────────
create table if not exists public.profiles (
  id            uuid references auth.users on delete cascade primary key,
  display_name  text,
  gemini_key    text,
  created_at    timestamptz default now() not null,
  updated_at    timestamptz default now() not null
);

alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile"   on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;

create policy "Users can read own profile"
  on public.profiles for select using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);

-- Auto-create profile on new user signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();


-- ── 2. Portfolio Holdings ─────────────────────────────────────
create table if not exists public.portfolio_holdings (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users on delete cascade not null,
  symbol      text not null,
  name        text,
  sector      text,
  qty         numeric(18,4) not null,
  avg_price   numeric(18,4) not null,
  buy_date    date,
  notes       text,
  created_at  timestamptz default now() not null,
  updated_at  timestamptz default now() not null,
  unique(user_id, symbol)
);

alter table public.portfolio_holdings enable row level security;

drop policy if exists "Users manage own holdings" on public.portfolio_holdings;

create policy "Users manage own holdings"
  on public.portfolio_holdings for all using (auth.uid() = user_id);


-- ── 3. Analysis History ───────────────────────────────────────
create table if not exists public.analysis_history (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users on delete cascade not null,
  run_at           timestamptz default now() not null,
  portfolio_value  numeric(18,2),
  holding_count    integer,
  signal_summary   jsonb default '{}',
  results          jsonb default '[]'
);

alter table public.analysis_history enable row level security;

drop policy if exists "Users manage own history" on public.analysis_history;

create policy "Users manage own history"
  on public.analysis_history for all using (auth.uid() = user_id);


-- ── 4. updated_at trigger ─────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_profiles_updated_at  on public.profiles;
drop trigger if exists set_holdings_updated_at  on public.portfolio_holdings;

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

create trigger set_holdings_updated_at
  before update on public.portfolio_holdings
  for each row execute procedure public.set_updated_at();
