-- Add per-user default account support
-- At most one active (non-archived) account per user can have is_default = true.

alter table public.accounts
  add column if not exists is_default boolean not null default false;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'accounts_archived_not_default'
      and conrelid = 'public.accounts'::regclass
  ) then
    alter table public.accounts
      add constraint accounts_archived_not_default
      check (not (archived and is_default));
  end if;
end $$;

create unique index if not exists accounts_one_default_per_user_idx
  on public.accounts (user_id)
  where is_default = true;

-- Expose is_default on account_balances (appended at end to preserve column order).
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
  )::numeric(14, 2) as current_balance,
  a.is_default
from public.accounts a;

-- Atomically set (or clear when p_account_id is null) the caller's default account.
create or replace function public.set_default_account(p_account_id uuid default null)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_archived boolean;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if p_account_id is not null then
    select a.archived into v_archived
    from public.accounts a
    where a.id = p_account_id
      and a.user_id = v_uid;

    if not found then
      raise exception 'Account not found';
    end if;

    if v_archived then
      raise exception 'Restore this account before setting it as default';
    end if;
  end if;

  update public.accounts
  set is_default = false
  where user_id = v_uid
    and is_default = true
    and (p_account_id is null or id <> p_account_id);

  if p_account_id is not null then
    update public.accounts
    set is_default = true
    where id = p_account_id
      and user_id = v_uid
      and is_default = false;
  end if;
end;
$$;

revoke all on function public.set_default_account(uuid) from public;
grant execute on function public.set_default_account(uuid) to authenticated;

notify pgrst, 'reload schema';
