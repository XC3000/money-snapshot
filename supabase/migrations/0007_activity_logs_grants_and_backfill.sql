-- Grant explicit SELECT and INSERT privileges on public.activity_logs to
-- authenticated users (required by Postgres when creating tables via migrations),
-- and backfill recent existing transactions into the audit trail.

grant usage on schema public to authenticated;
grant select, insert on table public.activity_logs to authenticated;
grant all privileges on table public.activity_logs to service_role;

-- Backfill up to the latest 150 transactions per user into activity_logs
insert into public.activity_logs (
  user_id,
  action,
  entity_type,
  entity_id,
  status,
  summary,
  details,
  created_at
)
select
  ranked.user_id,
  'transaction.created',
  'transaction',
  ranked.id,
  'succeeded',
  'Added '
    || case ranked.kind
         when 'income' then 'income'
         when 'transfer' then 'transfer'
         else 'expense'
       end
    || ' ₹'
    || to_char(ranked.amount, 'FM999,999,990.00')
    || coalesce(' · ' || nullif(trim(ranked.title), ''), ''),
  jsonb_build_object(
    'amount', ranked.amount,
    'kind', ranked.kind,
    'occurred_on', ranked.occurred_on,
    'title', ranked.title,
    'backfilled', true
  ),
  ranked.created_at
from (
  select
    t.*,
    row_number() over (
      partition by t.user_id
      order by t.occurred_on desc, t.created_at desc
    ) as rn
  from public.transactions t
  where not exists (
    select 1
    from public.activity_logs a
    where a.user_id = t.user_id
      and a.entity_id = t.id
  )
) as ranked
where ranked.rn <= 150;
