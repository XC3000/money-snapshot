-- Money Snapshot Phase 1 Initial Schema
-- Tables: profiles, accounts, categories, transactions, budgets
-- All money amounts stored as numeric(14,2) (never float).

create extension if not exists pgcrypto;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  display_name text,
  avatar_url text,
  monthly_income_target numeric(14, 2)
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_owner_all" on public.profiles;
create policy "profiles_owner_all"
on public.profiles
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- 2. Accounts
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  type text not null check (type in ('bank', 'cash', 'card', 'upi_wallet', 'investment')),
  opening_balance numeric(14, 2) not null default 0,
  archived boolean not null default false
);

create index if not exists accounts_user_archived_idx
  on public.accounts (user_id, archived);

alter table public.accounts enable row level security;

drop policy if exists "accounts_owner_all" on public.accounts;
create policy "accounts_owner_all"
on public.accounts
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- 3. Categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  kind text not null check (kind in ('income', 'expense')),
  icon text not null default 'circle',
  color text not null default 'ink-2',
  is_default boolean not null default false
);

create index if not exists categories_user_kind_idx
  on public.categories (user_id, kind);

alter table public.categories enable row level security;

drop policy if exists "categories_owner_all" on public.categories;
create policy "categories_owner_all"
on public.categories
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- 4. Transactions
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  amount numeric(14, 2) not null check (amount > 0),
  occurred_on date not null default current_date,
  note text,
  transfer_account_id uuid references public.accounts (id) on delete set null,
  constraint transactions_transfer_account_check check (
    (kind = 'transfer' and transfer_account_id is not null and transfer_account_id <> account_id)
    or (kind <> 'transfer' and transfer_account_id is null)
  )
);

create index if not exists transactions_user_occurred_on_idx
  on public.transactions (user_id, occurred_on desc, created_at desc);

alter table public.transactions enable row level security;

drop policy if exists "transactions_owner_all" on public.transactions;
create policy "transactions_owner_all"
on public.transactions
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- 5. Budgets
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  category_id uuid not null references public.categories (id) on delete cascade,
  month date not null,
  amount numeric(14, 2) not null check (amount >= 0),
  constraint budgets_month_first_day check (date_trunc('month', month)::date = month),
  constraint budgets_user_category_month_unique unique (user_id, category_id, month)
);

create index if not exists budgets_user_month_idx
  on public.budgets (user_id, month);

alter table public.budgets enable row level security;

drop policy if exists "budgets_owner_all" on public.budgets;
create policy "budgets_owner_all"
on public.budgets
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- 6. Auto-create profile and seed default categories on user creation
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_display_name text;
  v_avatar_url text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), '')
  );
  v_avatar_url := nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), '');

  insert into public.profiles (user_id, display_name, avatar_url)
  values (new.id, v_display_name, v_avatar_url)
  on conflict (user_id) do nothing;

  insert into public.categories (user_id, name, kind, icon, color, is_default)
  values
    -- Expense defaults
    (new.id, 'Food & Dining', 'expense', 'utensils', 'ink-2', true),
    (new.id, 'Groceries', 'expense', 'shopping-basket', 'ink-2', true),
    (new.id, 'Rent', 'expense', 'home', 'ink-2', true),
    (new.id, 'Transport', 'expense', 'car', 'ink-2', true),
    (new.id, 'Shopping', 'expense', 'shopping-bag', 'ink-2', true),
    (new.id, 'Bills & Utilities', 'expense', 'receipt', 'ink-2', true),
    (new.id, 'Health', 'expense', 'heart-pulse', 'ink-2', true),
    (new.id, 'Entertainment', 'expense', 'film', 'ink-2', true),
    (new.id, 'Travel', 'expense', 'plane', 'ink-2', true),
    (new.id, 'Education', 'expense', 'graduation-cap', 'ink-2', true),
    (new.id, 'Other', 'expense', 'tag', 'ink-2', true),
    -- Income defaults
    (new.id, 'Salary', 'income', 'briefcase', 'ink-2', true),
    (new.id, 'Freelance', 'income', 'laptop', 'ink-2', true),
    (new.id, 'Interest', 'income', 'percent', 'ink-2', true),
    (new.id, 'Gifts', 'income', 'gift', 'ink-2', true),
    (new.id, 'Other', 'income', 'plus-circle', 'ink-2', true);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

-- Backfill profiles and default categories for users created before this migration ran
insert into public.profiles (user_id, display_name, avatar_url)
select
  u.id,
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(u.raw_user_meta_data ->> 'name'), '')
  ),
  nullif(trim(u.raw_user_meta_data ->> 'avatar_url'), '')
from auth.users u
on conflict (user_id) do nothing;

insert into public.categories (user_id, name, kind, icon, color, is_default)
select
  u.id,
  seed.name,
  seed.kind,
  seed.icon,
  'ink-2',
  true
from auth.users u
cross join (
  values
    ('Food & Dining', 'expense', 'utensils'),
    ('Groceries', 'expense', 'shopping-basket'),
    ('Rent', 'expense', 'home'),
    ('Transport', 'expense', 'car'),
    ('Shopping', 'expense', 'shopping-bag'),
    ('Bills & Utilities', 'expense', 'receipt'),
    ('Health', 'expense', 'heart-pulse'),
    ('Entertainment', 'expense', 'film'),
    ('Travel', 'expense', 'plane'),
    ('Education', 'expense', 'graduation-cap'),
    ('Other', 'expense', 'tag'),
    ('Salary', 'income', 'briefcase'),
    ('Freelance', 'income', 'laptop'),
    ('Interest', 'income', 'percent'),
    ('Gifts', 'income', 'gift'),
    ('Other', 'income', 'plus-circle')
) as seed(name, kind, icon)
where not exists (
  select 1
  from public.categories c
  where c.user_id = u.id
);

-- 7. SQL view for account balances (security invoker respects RLS)
create or replace view public.account_balances
with (security_invoker = true) as
select
  a.id,
  a.user_id,
  a.name,
  a.type,
  a.opening_balance,
  a.archived,
  a.created_at,
  (
    a.opening_balance
    + coalesce((
        select sum(t.amount)
        from public.transactions t
        where t.account_id = a.id
          and t.kind = 'income'
      ), 0)
    - coalesce((
        select sum(t.amount)
        from public.transactions t
        where t.account_id = a.id
          and t.kind in ('expense', 'transfer')
      ), 0)
    + coalesce((
        select sum(t.amount)
        from public.transactions t
        where t.transfer_account_id = a.id
          and t.kind = 'transfer'
      ), 0)
  )::numeric(14, 2) as current_balance
from public.accounts a;

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.accounts,
  public.categories,
  public.transactions,
  public.budgets
to authenticated;
grant select on public.account_balances to authenticated;

notify pgrst, 'reload schema';
