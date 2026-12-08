-- Separate transaction title and description into distinct columns.
alter table public.transactions
  rename column note to title;

alter table public.transactions
  add column if not exists description text;

notify pgrst, 'reload schema';
