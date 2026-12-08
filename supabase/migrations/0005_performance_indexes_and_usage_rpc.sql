-- Performance indexes and server-side category usage aggregation RPC

create index if not exists transactions_user_account_idx
  on public.transactions (user_id, account_id);

create index if not exists transactions_user_category_idx
  on public.transactions (user_id, category_id)
  where category_id is not null;

-- Aggregate linked transactions + budgets per category in Postgres instead
-- of streaming every historical transaction row to Next.js.
create or replace function public.get_category_usage()
returns table (
  category_id uuid,
  usage_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    combined.category_id,
    sum(combined.cnt)::bigint as usage_count
  from (
    select t.category_id, count(*)::bigint as cnt
    from public.transactions t
    where t.user_id = auth.uid()
      and t.category_id is not null
    group by t.category_id
    union all
    select b.category_id, count(*)::bigint as cnt
    from public.budgets b
    where b.user_id = auth.uid()
    group by b.category_id
  ) as combined
  group by combined.category_id;
$$;
