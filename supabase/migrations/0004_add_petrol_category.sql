-- Add default "Petrol" expense category with a dedicated fuel-pump icon
-- ("tb-gas") and a distinct vibrant burnt-orange color ("#e85d04"),
-- and include it in handle_new_user() for newly registered accounts.

-- 1. Upgrade any existing placeholder "Petrol" category that still uses default tag/ink-2
update public.categories
set
  icon = 'tb-gas',
  color = '#e85d04',
  is_default = true
where kind = 'expense'
  and lower(trim(name)) = 'petrol'
  and (icon = 'tag' or color = 'ink-2');

-- 2. Seed "Petrol" for every existing user who doesn't already have it
insert into public.categories (user_id, name, kind, icon, color, is_default)
select
  u.id,
  'Petrol',
  'expense',
  'tb-gas',
  '#e85d04',
  true
from auth.users u
where not exists (
  select 1
  from public.categories c
  where c.user_id = u.id
    and c.kind = 'expense'
    and lower(trim(c.name)) = 'petrol'
);

-- 3. Update handle_new_user() so future users receive "Petrol" automatically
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
    (new.id, 'Food & Dining',     'expense', 'tb-kitchen',   'var(--chart-3)', true),
    (new.id, 'Groceries',         'expense', 'tb-cart',      'var(--chart-1)', true),
    (new.id, 'Rent',              'expense', 'tb-home',      'var(--chart-4)', true),
    (new.id, 'Transport',         'expense', 'tb-car',       'var(--chart-5)', true),
    (new.id, 'Petrol',            'expense', 'tb-gas',       '#e85d04',        true),
    (new.id, 'Shopping',          'expense', 'tb-bag',       'var(--chart-7)', true),
    (new.id, 'Bills & Utilities', 'expense', 'tb-bolt',      'var(--chart-2)', true),
    (new.id, 'Health',            'expense', 'tb-heartbeat', 'var(--cat-9)',   true),
    (new.id, 'Entertainment',     'expense', 'tb-movie',     'var(--chart-8)', true),
    (new.id, 'Travel',            'expense', 'tb-plane',     'var(--cat-10)',  true),
    (new.id, 'Education',         'expense', 'tb-school',    'var(--chart-6)', true),
    (new.id, 'Other',             'expense', 'tb-tag',       'var(--cat-16)',  true),
    -- Income defaults
    (new.id, 'Salary',            'income',  'tb-briefcase', 'var(--chart-1)', true),
    (new.id, 'Freelance',         'income',  'tb-laptop',    'var(--cat-10)',  true),
    (new.id, 'Interest',          'income',  'tb-percent',   'var(--chart-2)', true),
    (new.id, 'Gifts',             'income',  'tb-gift',      'var(--cat-12)',  true),
    (new.id, 'Other',             'income',  'plus-circle',  'var(--chart-8)', true);

  return new;
end;
$$;
