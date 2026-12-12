-- People (contacts) and per-expense shares ("Splitwise-lite").
-- A person is a contact owned by a user (name + optional email). Expenses can be
-- tagged with people and a custom share amount each. Shares are tracked as
-- "owes me" balances that can be settled; they do NOT change budget totals.
-- A person who signs up with the same *verified* email can read the expenses
-- they were tagged on through the security-definer RPC `shared_expenses_for_me()`.

-- 1. People
create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  email text check (email is null or (email = lower(trim(email)) and char_length(email) between 3 and 254)),
  archived boolean not null default false
);

create unique index if not exists people_user_email_unique
  on public.people (user_id, email)
  where email is not null;

create index if not exists people_user_archived_idx
  on public.people (user_id, archived);

create index if not exists people_email_idx
  on public.people (email)
  where email is not null;

alter table public.people enable row level security;

drop policy if exists "people_owner_all" on public.people;
create policy "people_owner_all"
on public.people
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

grant select, insert, update, delete on table public.people to authenticated;
grant all privileges on table public.people to service_role;

-- 2. Transaction ↔ people shares
create table if not exists public.transaction_people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  share_amount numeric(14, 2) not null default 0 check (share_amount >= 0),
  settled_at timestamptz,
  constraint transaction_people_unique unique (transaction_id, person_id)
);

create index if not exists transaction_people_user_person_idx
  on public.transaction_people (user_id, person_id);

create index if not exists transaction_people_transaction_idx
  on public.transaction_people (transaction_id);

alter table public.transaction_people enable row level security;

drop policy if exists "transaction_people_owner_all" on public.transaction_people;
create policy "transaction_people_owner_all"
on public.transaction_people
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

grant select, insert, update, delete on table public.transaction_people to authenticated;
grant all privileges on table public.transaction_people to service_role;

-- 3. Integrity guard: parent must be the same user's expense, person must be the
-- same user's contact, and shares on one transaction can't exceed its amount.
create or replace function public.transaction_people_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_tx record;
  v_person_owner uuid;
  v_total numeric(14, 2);
begin
  select t.user_id, t.kind, t.amount
    into v_tx
  from public.transactions t
  where t.id = new.transaction_id;

  if not found or v_tx.user_id <> new.user_id then
    raise exception 'Transaction not found.' using errcode = '23503';
  end if;

  if v_tx.kind <> 'expense' then
    raise exception 'People can only be tagged on expenses.' using errcode = '23514';
  end if;

  select p.user_id into v_person_owner
  from public.people p
  where p.id = new.person_id;

  if v_person_owner is null or v_person_owner <> new.user_id then
    raise exception 'Person not found.' using errcode = '23503';
  end if;

  select coalesce(sum(tp.share_amount), 0) into v_total
  from public.transaction_people tp
  where tp.transaction_id = new.transaction_id
    and tp.id <> new.id;

  if v_total + new.share_amount > v_tx.amount then
    raise exception 'Shares add up to more than the expense amount.' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists transaction_people_guard on public.transaction_people;
create trigger transaction_people_guard
before insert or update on public.transaction_people
for each row
execute function public.transaction_people_guard();

-- If an expense becomes income/transfer, its shares no longer make sense.
create or replace function public.transactions_drop_shares_on_kind_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.kind <> 'expense' and old.kind = 'expense' then
    delete from public.transaction_people where transaction_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_drop_shares_on_kind_change on public.transactions;
create trigger transactions_drop_shares_on_kind_change
after update of kind on public.transactions
for each row
execute function public.transactions_drop_shares_on_kind_change();

-- 4. Atomically replace a transaction's shares (keeps settled_at for people who
-- stay tagged). p_shares: [{ "person_id": uuid, "share_amount": number }, ...]
create or replace function public.set_transaction_shares(
  p_transaction_id uuid,
  p_shares jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.transactions t
    where t.id = p_transaction_id and t.user_id = auth.uid()
  ) then
    raise exception 'Transaction not found.' using errcode = '23503';
  end if;

  delete from public.transaction_people tp
  where tp.transaction_id = p_transaction_id
    and tp.user_id = auth.uid()
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(p_shares, '[]'::jsonb)) s
      where (s ->> 'person_id')::uuid = tp.person_id
    );

  -- Zero out kept rows first so the per-row sum check isn't tripped by
  -- the old amounts while new amounts are being written.
  update public.transaction_people tp
  set share_amount = 0
  where tp.transaction_id = p_transaction_id
    and tp.user_id = auth.uid();

  insert into public.transaction_people (user_id, transaction_id, person_id, share_amount)
  select
    auth.uid(),
    p_transaction_id,
    (s ->> 'person_id')::uuid,
    round((s ->> 'share_amount')::numeric, 2)
  from jsonb_array_elements(coalesce(p_shares, '[]'::jsonb)) s
  on conflict (transaction_id, person_id)
  do update set share_amount = excluded.share_amount;
end;
$$;

revoke all on function public.set_transaction_shares(uuid, jsonb) from public;
grant execute on function public.set_transaction_shares(uuid, jsonb) to authenticated;

-- 5. Insights: who you spend with most, over a date window.
create or replace function public.people_spend_summary(
  p_from date default null,
  p_to date default null
)
returns table (
  person_id uuid,
  expense_count bigint,
  shared_total numeric,
  share_total numeric,
  outstanding numeric,
  last_tagged_on date
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    tp.person_id,
    count(*)::bigint as expense_count,
    coalesce(sum(t.amount), 0) as shared_total,
    coalesce(sum(tp.share_amount), 0) as share_total,
    coalesce(sum(tp.share_amount) filter (where tp.settled_at is null), 0) as outstanding,
    max(t.occurred_on) as last_tagged_on
  from public.transaction_people tp
  join public.transactions t on t.id = tp.transaction_id
  where tp.user_id = auth.uid()
    and (p_from is null or t.occurred_on >= p_from)
    and (p_to is null or t.occurred_on <= p_to)
  group by tp.person_id;
$$;

revoke all on function public.people_spend_summary(date, date) from public;
grant execute on function public.people_spend_summary(date, date) to authenticated;

-- 6. Read-only view for the tagged person (matched by verified email).
-- Returns only the minimum: who tagged you, what, when, total, category, your share.
create or replace function public.shared_expenses_for_me()
returns table (
  share_id uuid,
  owner_name text,
  title text,
  occurred_on date,
  total_amount numeric,
  category_name text,
  share_amount numeric,
  settled_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  select lower(u.email) into v_email
  from auth.users u
  where u.id = auth.uid()
    and u.email_confirmed_at is not null;

  if v_email is null then
    return;
  end if;

  return query
  select
    tp.id,
    coalesce(nullif(trim(pr.display_name), ''), 'Someone')::text,
    t.title,
    t.occurred_on,
    t.amount,
    c.name,
    tp.share_amount,
    tp.settled_at
  from public.people p
  join public.transaction_people tp on tp.person_id = p.id
  join public.transactions t on t.id = tp.transaction_id
  left join public.categories c on c.id = t.category_id
  left join public.profiles pr on pr.user_id = p.user_id
  where p.email = v_email
    and p.user_id <> auth.uid()
  order by t.occurred_on desc, t.created_at desc
  limit 500;
end;
$$;

revoke all on function public.shared_expenses_for_me() from public;
grant execute on function public.shared_expenses_for_me() to authenticated;

-- 7. Allow 'person' entries in the audit log.
alter table public.activity_logs
  drop constraint if exists activity_logs_entity_type_check;
alter table public.activity_logs
  add constraint activity_logs_entity_type_check
  check (entity_type in ('transaction', 'category', 'account', 'profile', 'person'));
