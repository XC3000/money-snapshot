-- Returns / refunds and partial settlements with timestamps.
-- 1. `transaction_returns`: records partial or full refunds on an expense,
--    with timestamp (`occurred_at`), destination account (`account_id`), and note.
--    Credited directly in `account_balances` without inflating Income.
-- 2. `transaction_return_shares`: allocates part or all of a return to
--    specific tagged people (unallocated remainder reduces the owner's own portion).
-- 3. `transaction_share_settlements`: records partial or full repayments from a
--    tagged person with exact timestamps (`settled_at`) and notes.

-- 1. Returns / refunds on expenses
create table if not exists public.transaction_returns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  note text check (note is null or char_length(trim(note)) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists transaction_returns_user_tx_idx
  on public.transaction_returns (user_id, transaction_id, occurred_at desc);

create index if not exists transaction_returns_account_idx
  on public.transaction_returns (account_id);

alter table public.transaction_returns enable row level security;

drop policy if exists "transaction_returns_owner_all" on public.transaction_returns;
create policy "transaction_returns_owner_all"
on public.transaction_returns
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

grant select, insert, update, delete on table public.transaction_returns to authenticated;
grant all privileges on table public.transaction_returns to service_role;

-- 2. Per-person allocation of a return
create table if not exists public.transaction_return_shares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  return_id uuid not null references public.transaction_returns (id) on delete cascade,
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  constraint transaction_return_shares_unique unique (return_id, person_id),
  constraint transaction_return_shares_tp_fk
    foreign key (transaction_id, person_id)
    references public.transaction_people (transaction_id, person_id)
    on delete cascade
);

create index if not exists transaction_return_shares_tx_person_idx
  on public.transaction_return_shares (user_id, transaction_id, person_id);

create index if not exists transaction_return_shares_return_idx
  on public.transaction_return_shares (return_id);

alter table public.transaction_return_shares enable row level security;

drop policy if exists "transaction_return_shares_owner_all" on public.transaction_return_shares;
create policy "transaction_return_shares_owner_all"
on public.transaction_return_shares
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

grant select, insert, update, delete on table public.transaction_return_shares to authenticated;
grant all privileges on table public.transaction_return_shares to service_role;

-- 3. Timestamped partial & full settlements per tagged share
create table if not exists public.transaction_share_settlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  settled_at timestamptz not null default now(),
  note text check (note is null or char_length(trim(note)) <= 200),
  created_at timestamptz not null default now(),
  constraint transaction_share_settlements_tp_fk
    foreign key (transaction_id, person_id)
    references public.transaction_people (transaction_id, person_id)
    on delete cascade
);

create index if not exists transaction_share_settlements_tx_person_idx
  on public.transaction_share_settlements (user_id, transaction_id, person_id, settled_at desc);

alter table public.transaction_share_settlements enable row level security;

drop policy if exists "transaction_share_settlements_owner_all" on public.transaction_share_settlements;
create policy "transaction_share_settlements_owner_all"
on public.transaction_share_settlements
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

grant select, insert, update, delete on table public.transaction_share_settlements to authenticated;
grant all privileges on table public.transaction_share_settlements to service_role;

-- 4. Backfill existing full settlements so history & totals stay seamless
insert into public.transaction_share_settlements (user_id, transaction_id, person_id, amount, settled_at)
select tp.user_id, tp.transaction_id, tp.person_id, tp.share_amount, tp.settled_at
from public.transaction_people tp
where tp.settled_at is not null
  and tp.share_amount > 0
  and not exists (
    select 1
    from public.transaction_share_settlements s
    where s.transaction_id = tp.transaction_id
      and s.person_id = tp.person_id
  );

-- 5. Integrity triggers
create or replace function public.transaction_returns_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_tx record;
  v_acc_owner uuid;
  v_other_returns numeric(14, 2);
begin
  select t.user_id, t.kind, t.amount
    into v_tx
  from public.transactions t
  where t.id = new.transaction_id;

  if not found or v_tx.user_id <> new.user_id then
    raise exception 'Transaction not found.' using errcode = '23503';
  end if;

  if v_tx.kind <> 'expense' then
    raise exception 'Returns can only be recorded on expenses.' using errcode = '23514';
  end if;

  select a.user_id into v_acc_owner
  from public.accounts a
  where a.id = new.account_id;

  if v_acc_owner is null or v_acc_owner <> new.user_id then
    raise exception 'Account not found.' using errcode = '23503';
  end if;

  select coalesce(sum(r.amount), 0) into v_other_returns
  from public.transaction_returns r
  where r.transaction_id = new.transaction_id
    and r.id <> new.id;

  if v_other_returns + new.amount > v_tx.amount then
    raise exception 'Total returns cannot exceed the original expense amount.' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists transaction_returns_guard on public.transaction_returns;
create trigger transaction_returns_guard
before insert or update on public.transaction_returns
for each row
execute function public.transaction_returns_guard();

create or replace function public.transaction_return_shares_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_ret record;
  v_tp record;
  v_other_ret_alloc numeric(14, 2);
  v_other_person_ret numeric(14, 2);
begin
  select r.user_id, r.transaction_id, r.amount
    into v_ret
  from public.transaction_returns r
  where r.id = new.return_id;

  if not found or v_ret.user_id <> new.user_id or v_ret.transaction_id <> new.transaction_id then
    raise exception 'Return record not found for this transaction.' using errcode = '23503';
  end if;

  select tp.user_id, tp.share_amount
    into v_tp
  from public.transaction_people tp
  where tp.transaction_id = new.transaction_id
    and tp.person_id = new.person_id;

  if not found or v_tp.user_id <> new.user_id then
    raise exception 'Person is not tagged on this expense.' using errcode = '23503';
  end if;

  select coalesce(sum(trs.amount), 0) into v_other_ret_alloc
  from public.transaction_return_shares trs
  where trs.return_id = new.return_id
    and trs.id <> new.id;

  if v_other_ret_alloc + new.amount > v_ret.amount then
    raise exception 'Allocated return shares exceed the return amount.' using errcode = '23514';
  end if;

  select coalesce(sum(trs.amount), 0) into v_other_person_ret
  from public.transaction_return_shares trs
  where trs.transaction_id = new.transaction_id
    and trs.person_id = new.person_id
    and trs.id <> new.id;

  if v_other_person_ret + new.amount > v_tp.share_amount then
    raise exception 'Returns for this person cannot exceed their original share.' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists transaction_return_shares_guard on public.transaction_return_shares;
create trigger transaction_return_shares_guard
before insert or update on public.transaction_return_shares
for each row
execute function public.transaction_return_shares_guard();

create or replace function public.transaction_share_settlements_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_tp record;
  v_returned numeric(14, 2);
  v_other_settled numeric(14, 2);
  v_net_share numeric(14, 2);
begin
  select tp.user_id, tp.share_amount
    into v_tp
  from public.transaction_people tp
  where tp.transaction_id = new.transaction_id
    and tp.person_id = new.person_id;

  if not found or v_tp.user_id <> new.user_id then
    raise exception 'Tagged share not found.' using errcode = '23503';
  end if;

  select coalesce(sum(trs.amount), 0) into v_returned
  from public.transaction_return_shares trs
  where trs.transaction_id = new.transaction_id
    and trs.person_id = new.person_id;

  select coalesce(sum(tss.amount), 0) into v_other_settled
  from public.transaction_share_settlements tss
  where tss.transaction_id = new.transaction_id
    and tss.person_id = new.person_id
    and tss.id <> new.id;

  v_net_share := greatest(0, v_tp.share_amount - v_returned);
  if v_other_settled + new.amount > v_net_share then
    raise exception 'Settlement exceeds the remaining balance owed.' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists transaction_share_settlements_guard on public.transaction_share_settlements;
create trigger transaction_share_settlements_guard
before insert or update on public.transaction_share_settlements
for each row
execute function public.transaction_share_settlements_guard();

-- Keep transaction_people.settled_at synchronized automatically
create or replace function public.recompute_share_settled_at(
  p_transaction_id uuid,
  p_person_id uuid
)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_share_amount numeric(14, 2);
  v_returned numeric(14, 2);
  v_settled numeric(14, 2);
  v_latest_at timestamptz;
  v_net numeric(14, 2);
  v_next_settled_at timestamptz;
begin
  select tp.share_amount into v_share_amount
  from public.transaction_people tp
  where tp.transaction_id = p_transaction_id
    and tp.person_id = p_person_id;

  if not found then
    return;
  end if;

  select coalesce(sum(trs.amount), 0) into v_returned
  from public.transaction_return_shares trs
  where trs.transaction_id = p_transaction_id
    and trs.person_id = p_person_id;

  select coalesce(sum(tss.amount), 0), max(tss.settled_at)
    into v_settled, v_latest_at
  from public.transaction_share_settlements tss
  where tss.transaction_id = p_transaction_id
    and tss.person_id = p_person_id;

  v_net := greatest(0, v_share_amount - v_returned);
  if v_net > 0 and v_settled >= v_net then
    v_next_settled_at := v_latest_at;
  else
    v_next_settled_at := null;
  end if;

  update public.transaction_people
  set settled_at = v_next_settled_at
  where transaction_id = p_transaction_id
    and person_id = p_person_id
    and settled_at is distinct from v_next_settled_at;
end;
$$;

create or replace function public.sync_settled_at_from_child()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_share_settled_at(old.transaction_id, old.person_id);
    return old;
  end if;
  perform public.recompute_share_settled_at(new.transaction_id, new.person_id);
  return new;
end;
$$;

drop trigger if exists sync_settled_at_on_settlements on public.transaction_share_settlements;
create trigger sync_settled_at_on_settlements
after insert or update or delete on public.transaction_share_settlements
for each row
execute function public.sync_settled_at_from_child();

drop trigger if exists sync_settled_at_on_return_shares on public.transaction_return_shares;
create trigger sync_settled_at_on_return_shares
after insert or update or delete on public.transaction_return_shares
for each row
execute function public.sync_settled_at_from_child();

create or replace function public.sync_settled_at_on_share_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.share_amount is distinct from old.share_amount then
    perform public.recompute_share_settled_at(new.transaction_id, new.person_id);
  end if;
  return new;
end;
$$;

drop trigger if exists sync_settled_at_on_share_update on public.transaction_people;
create trigger sync_settled_at_on_share_update
after update of share_amount on public.transaction_people
for each row
execute function public.sync_settled_at_on_share_update();

-- Guard transaction edits against existing returns & defer share sum check
create or replace function public.transactions_amount_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_returned numeric(14, 2);
begin
  if new.kind = 'expense' then
    select coalesce(sum(r.amount), 0) into v_returned
    from public.transaction_returns r
    where r.transaction_id = new.id;

    if new.amount < v_returned then
      raise exception 'Amount cannot be less than recorded returns (₹%).', v_returned
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_amount_guard on public.transactions;
create trigger transactions_amount_guard
before update of amount on public.transactions
for each row
execute function public.transactions_amount_guard();

create or replace function public.transactions_drop_shares_on_kind_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.kind <> 'expense' and old.kind = 'expense' then
    delete from public.transaction_people where transaction_id = new.id;
    delete from public.transaction_returns where transaction_id = new.id;
  end if;
  return new;
end;
$$;

-- Split sum check out of transaction_people_guard into a deferred constraint trigger
-- so multi-person updates inside set_transaction_shares don't trip intermediate states.
create or replace function public.transaction_people_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_tx record;
  v_person_owner uuid;
begin
  select t.user_id, t.kind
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

  return new;
end;
$$;

create or replace function public.transaction_people_sum_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_tx_amount numeric(14, 2);
  v_total numeric(14, 2);
  v_returned numeric(14, 2);
begin
  select t.amount into v_tx_amount
  from public.transactions t
  where t.id = new.transaction_id;

  if found then
    select coalesce(sum(tp.share_amount), 0) into v_total
    from public.transaction_people tp
    where tp.transaction_id = new.transaction_id;

    if v_total > v_tx_amount then
      raise exception 'Shares add up to more than the expense amount.' using errcode = '23514';
    end if;
  end if;

  select coalesce(sum(trs.amount), 0) into v_returned
  from public.transaction_return_shares trs
  where trs.transaction_id = new.transaction_id
    and trs.person_id = new.person_id;

  if new.share_amount < v_returned then
    raise exception 'Share cannot be less than recorded returns for this person.' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists transaction_people_sum_guard on public.transaction_people;
create constraint trigger transaction_people_sum_guard
after insert or update on public.transaction_people
deferrable initially deferred
for each row
execute function public.transaction_people_sum_guard();

-- Update set_transaction_shares without temporary zeroing
create or replace function public.set_transaction_shares(
  p_transaction_id uuid,
  p_shares jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_bad record;
begin
  if not exists (
    select 1 from public.transactions t
    where t.id = p_transaction_id and t.user_id = auth.uid()
  ) then
    raise exception 'Transaction not found.' using errcode = '23503';
  end if;

  -- Prevent untagging a person who already has recorded returns or settlements.
  select p.name into v_bad
  from public.transaction_people tp
  join public.people p on p.id = tp.person_id
  where tp.transaction_id = p_transaction_id
    and tp.user_id = auth.uid()
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(p_shares, '[]'::jsonb)) s
      where (s ->> 'person_id')::uuid = tp.person_id
    )
    and (
      exists (
        select 1 from public.transaction_return_shares trs
        where trs.transaction_id = tp.transaction_id
          and trs.person_id = tp.person_id
      )
      or exists (
        select 1 from public.transaction_share_settlements tss
        where tss.transaction_id = tp.transaction_id
          and tss.person_id = tp.person_id
      )
    )
  limit 1;

  if found then
    raise exception 'Remove recorded returns or settlements for % before untagging them.', v_bad.name
      using errcode = '23514';
  end if;

  -- Prevent lowering a person's share below what has already been returned for them.
  select p.name, coalesce(ret.total, 0) as returned_total into v_bad
  from jsonb_array_elements(coalesce(p_shares, '[]'::jsonb)) s
  join public.people p on p.id = (s ->> 'person_id')::uuid
  left join lateral (
    select coalesce(sum(trs.amount), 0) as total
    from public.transaction_return_shares trs
    where trs.transaction_id = p_transaction_id
      and trs.person_id = (s ->> 'person_id')::uuid
  ) ret on true
  where round((s ->> 'share_amount')::numeric, 2) < coalesce(ret.total, 0)
  limit 1;

  if found then
    raise exception '%''s share cannot be less than their recorded returns (₹%).', v_bad.name, v_bad.returned_total
      using errcode = '23514';
  end if;

  delete from public.transaction_people tp
  where tp.transaction_id = p_transaction_id
    and tp.user_id = auth.uid()
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(p_shares, '[]'::jsonb)) s
      where (s ->> 'person_id')::uuid = tp.person_id
    );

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

-- 6. Credit refunds directly in account_balances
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
    + coalesce((
        select sum(r.amount)
        from public.transaction_returns r
        where r.account_id = a.id
      ), 0)
  )::numeric(14, 2) as current_balance,
  a.is_default
from public.accounts a;

grant select on public.account_balances to authenticated;

-- 7. Update people_spend_summary to reflect returns & partial settlements
drop function if exists public.people_spend_summary(date, date);
create function public.people_spend_summary(
  p_from date default null,
  p_to date default null
)
returns table (
  person_id uuid,
  expense_count bigint,
  shared_total numeric,
  share_total numeric,
  outstanding numeric,
  last_tagged_on date,
  returned_total numeric,
  settled_total numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    tp.person_id,
    count(*)::bigint as expense_count,
    coalesce(sum(greatest(0, t.amount - coalesce(ret_tx.total, 0))), 0) as shared_total,
    coalesce(sum(greatest(0, tp.share_amount - coalesce(ret_p.total, 0))), 0) as share_total,
    coalesce(
      sum(greatest(0, tp.share_amount - coalesce(ret_p.total, 0)) - coalesce(set_p.total, 0)),
      0
    ) as outstanding,
    max(t.occurred_on) as last_tagged_on,
    coalesce(sum(coalesce(ret_p.total, 0)), 0) as returned_total,
    coalesce(sum(coalesce(set_p.total, 0)), 0) as settled_total
  from public.transaction_people tp
  join public.transactions t on t.id = tp.transaction_id
  left join lateral (
    select coalesce(sum(r.amount), 0) as total
    from public.transaction_returns r
    where r.transaction_id = t.id
  ) ret_tx on true
  left join lateral (
    select coalesce(sum(trs.amount), 0) as total
    from public.transaction_return_shares trs
    where trs.transaction_id = tp.transaction_id
      and trs.person_id = tp.person_id
  ) ret_p on true
  left join lateral (
    select coalesce(sum(tss.amount), 0) as total
    from public.transaction_share_settlements tss
    where tss.transaction_id = tp.transaction_id
      and tss.person_id = tp.person_id
  ) set_p on true
  where tp.user_id = auth.uid()
    and (p_from is null or t.occurred_on >= p_from)
    and (p_to is null or t.occurred_on <= p_to)
  group by tp.person_id;
$$;

revoke all on function public.people_spend_summary(date, date) from public;
grant execute on function public.people_spend_summary(date, date) to authenticated;

-- 8. Update shared_expenses_for_me() to include returns, partial settlements, and timestamped events
drop function if exists public.shared_expenses_for_me();
create function public.shared_expenses_for_me()
returns table (
  share_id uuid,
  owner_id uuid,
  owner_name text,
  title text,
  occurred_on date,
  total_amount numeric,
  category_name text,
  share_amount numeric,
  settled_at timestamptz,
  returned_amount numeric,
  settled_amount numeric,
  events jsonb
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
    p.user_id,
    coalesce(nullif(trim(pr.display_name), ''), 'Someone')::text,
    t.title,
    t.occurred_on,
    t.amount,
    c.name,
    tp.share_amount,
    tp.settled_at,
    coalesce(ret_p.total, 0) as returned_amount,
    coalesce(set_p.total, 0) as settled_amount,
    coalesce(ev.items, '[]'::jsonb) as events
  from public.people p
  join public.transaction_people tp on tp.person_id = p.id
  join public.transactions t on t.id = tp.transaction_id
  left join public.categories c on c.id = t.category_id
  left join public.profiles pr on pr.user_id = p.user_id
  left join lateral (
    select coalesce(sum(trs.amount), 0) as total
    from public.transaction_return_shares trs
    where trs.transaction_id = tp.transaction_id
      and trs.person_id = tp.person_id
  ) ret_p on true
  left join lateral (
    select coalesce(sum(tss.amount), 0) as total
    from public.transaction_share_settlements tss
    where tss.transaction_id = tp.transaction_id
      and tss.person_id = tp.person_id
  ) set_p on true
  left join lateral (
    select jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'kind', e.kind,
        'amount', e.amount,
        'occurred_at', e.occurred_at,
        'note', e.note
      )
      order by e.occurred_at asc
    ) as items
    from (
      select
        trs.id::text as id,
        'return'::text as kind,
        trs.amount as amount,
        tr.occurred_at as occurred_at,
        tr.note as note
      from public.transaction_return_shares trs
      join public.transaction_returns tr on tr.id = trs.return_id
      where trs.transaction_id = tp.transaction_id
        and trs.person_id = tp.person_id
      union all
      select
        tss.id::text as id,
        'settlement'::text as kind,
        tss.amount as amount,
        tss.settled_at as occurred_at,
        tss.note as note
      from public.transaction_share_settlements tss
      where tss.transaction_id = tp.transaction_id
        and tss.person_id = tp.person_id
    ) e
  ) ev on true
  where p.email = v_email
    and p.user_id <> auth.uid()
  order by t.occurred_on desc, t.created_at desc
  limit 500;
end;
$$;

revoke all on function public.shared_expenses_for_me() from public;
grant execute on function public.shared_expenses_for_me() to authenticated;

notify pgrst, 'reload schema';
