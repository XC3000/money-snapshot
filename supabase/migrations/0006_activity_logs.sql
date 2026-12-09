-- Read-only audit trail for user actions (adds, edits, deletions, restores,
-- tag changes, and optimistic background mutation failures).

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action text not null,
  entity_type text not null check (entity_type in ('transaction', 'category', 'account', 'profile')),
  entity_id uuid,
  status text not null default 'succeeded' check (status in ('succeeded', 'failed')),
  summary text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists activity_logs_user_created_idx
  on public.activity_logs (user_id, created_at desc);

create index if not exists activity_logs_user_status_created_idx
  on public.activity_logs (user_id, status, created_at desc);

alter table public.activity_logs enable row level security;

-- Strictly read + append-only: no update or delete policies exist for users.
drop policy if exists "activity_logs_owner_select" on public.activity_logs;
create policy "activity_logs_owner_select"
on public.activity_logs
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "activity_logs_owner_insert" on public.activity_logs;
create policy "activity_logs_owner_insert"
on public.activity_logs
for insert
to authenticated
with check (user_id = auth.uid());
