-- Assign unique, suitable icons and 16 distinct vibrant colors to categories,
-- and update handle_new_user() so new accounts inherit the vibrant palette.

update public.categories as c
set
  icon = v.icon,
  color = v.color
from (
  values
    -- Expense categories (16 unique icons + 16 unique vibrant colors)
    ('food & dining',     'expense', 'tb-kitchen',   'var(--chart-3)'),
    ('groceries',         'expense', 'tb-cart',      'var(--chart-1)'),
    ('rent',              'expense', 'tb-home',      'var(--chart-4)'),
    ('transport',         'expense', 'tb-car',       'var(--chart-5)'),
    ('shopping',          'expense', 'tb-bag',       'var(--chart-7)'),
    ('bills & utilities', 'expense', 'tb-bolt',      'var(--chart-2)'),
    ('health',            'expense', 'tb-heartbeat', 'var(--cat-9)'),
    ('entertainment',     'expense', 'tb-movie',     'var(--chart-8)'),
    ('travel',            'expense', 'tb-plane',     'var(--cat-10)'),
    ('education',         'expense', 'tb-school',    'var(--chart-6)'),
    ('apparel',           'expense', 'tb-shirt',     'var(--cat-11)'),
    ('beauty',            'expense', 'tb-sparkles',  'var(--cat-12)'),
    ('household',         'expense', 'tb-sofa',      'var(--cat-13)'),
    ('parking',           'expense', 'tb-parking',   'var(--cat-14)'),
    ('social life',       'expense', 'tb-friends',   'var(--cat-15)'),
    ('other',             'expense', 'tb-tag',       'var(--cat-16)'),

    -- Common extra expense categories
    ('coffee',            'expense', 'tb-coffee',    'var(--cat-11)'),
    ('pets',              'expense', 'tb-paw',       'var(--cat-12)'),
    ('subscriptions',     'expense', 'tb-repeat',    'var(--cat-14)'),
    ('fitness',           'expense', 'tb-barbell',   'var(--cat-13)'),
    ('internet',          'expense', 'tb-wifi',      'var(--cat-10)'),
    ('mobile',            'expense', 'tb-mobile',    'var(--chart-4)'),

    -- Income categories (5 unique icons + 5 unique vibrant colors)
    ('salary',            'income',  'tb-briefcase', 'var(--chart-1)'),
    ('freelance',         'income',  'tb-laptop',    'var(--cat-10)'),
    ('interest',          'income',  'tb-percent',   'var(--chart-2)'),
    ('gifts',             'income',  'tb-gift',      'var(--cat-12)'),
    ('other',             'income',  'plus-circle',  'var(--chart-8)')
) as v(name_lower, kind, icon, color)
where lower(trim(c.name)) = v.name_lower
  and c.kind = v.kind;

-- Update handle_new_user() so future users get vibrant colors & distinct icons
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
