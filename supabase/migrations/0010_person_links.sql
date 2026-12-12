-- Two-way linked people, no accept step.
-- When a user adds a person whose email belongs to another user with a
-- *verified* email, both sides are linked automatically:
--   * the person row gets linked_user_id = the other user, and
--   * the other user gets a mirror person row for the adder (linked back).
-- If the other user signs up (or verifies their email) later, the link and
-- mirror rows are created at that moment by a trigger on auth.users.
-- Only names and emails are shared; each side still sees only the expenses
-- they were tagged on (via shared_expenses_for_me).

-- 1. Column
alter table public.people
  add column if not exists linked_user_id uuid references auth.users (id) on delete set null;

create index if not exists people_linked_user_idx
  on public.people (linked_user_id)
  where linked_user_id is not null;

-- 2. Helpers
create or replace function public.verified_user_id_for_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.id
  from auth.users u
  where p_email is not null
    and lower(u.email) = lower(p_email)
    and u.email_confirmed_at is not null
  limit 1;
$$;

revoke all on function public.verified_user_id_for_email(text) from public, anon, authenticated;

create or replace function public.person_display_name_for_user(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select left(
    coalesce(
      nullif(trim(pr.display_name), ''),
      nullif(split_part(u.email, '@', 1), ''),
      'Someone'
    ),
    60
  )
  from auth.users u
  left join public.profiles pr on pr.user_id = u.id
  where u.id = p_user_id;
$$;

revoke all on function public.person_display_name_for_user(uuid) from public, anon, authenticated;

-- Give p_owner a person row for p_other (linked), or link the one they have.
-- Never un-archives: if the owner archived that contact, it stays archived.
create or replace function public.ensure_mirror_person(p_owner uuid, p_other uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_other_email text;
begin
  if p_owner is null or p_other is null or p_owner = p_other then
    return;
  end if;

  select lower(u.email) into v_other_email
  from auth.users u
  where u.id = p_other and u.email_confirmed_at is not null;

  if v_other_email is null then
    return;
  end if;

  insert into public.people (user_id, name, email, linked_user_id)
  values (
    p_owner,
    public.person_display_name_for_user(p_other),
    v_other_email,
    p_other
  )
  on conflict (user_id, email) where email is not null
  do update set linked_user_id = excluded.linked_user_id
  where public.people.linked_user_id is distinct from excluded.linked_user_id;
end;
$$;

revoke all on function public.ensure_mirror_person(uuid, uuid) from public, anon, authenticated;

-- 3. Link on add / email change
create or replace function public.people_set_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_linked uuid;
begin
  v_linked := public.verified_user_id_for_email(new.email);
  if v_linked = new.user_id then
    v_linked := null;
  end if;
  new.linked_user_id := v_linked;
  return new;
end;
$$;

drop trigger if exists people_set_link on public.people;
create trigger people_set_link
before insert or update of email on public.people
for each row
execute function public.people_set_link();

create or replace function public.people_create_mirror()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Only for rows a user wrote directly; mirror inserts must not recurse.
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.linked_user_id is not null then
    perform public.ensure_mirror_person(new.linked_user_id, new.user_id);
  end if;
  return new;
end;
$$;

drop trigger if exists people_create_mirror on public.people;
create trigger people_create_mirror
after insert or update of email on public.people
for each row
execute function public.people_create_mirror();

-- 4. Link when someone signs up or verifies their email later
create or replace function public.link_people_for_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  r record;
begin
  select lower(u.email) into v_email
  from auth.users u
  where u.id = p_user_id and u.email_confirmed_at is not null;

  if v_email is null then
    return;
  end if;

  -- Rows other users created for this email now point at this user...
  for r in
    update public.people p
    set linked_user_id = p_user_id
    where p.email = v_email
      and p.user_id <> p_user_id
    returning p.user_id
  loop
    -- ...and this user gets each of those adders in their own list.
    perform public.ensure_mirror_person(p_user_id, r.user_id);
  end loop;

  -- This user's own contacts whose emails belong to verified users.
  for r in
    update public.people p
    set linked_user_id = u.id
    from auth.users u
    where p.user_id = p_user_id
      and p.email is not null
      and lower(u.email) = p.email
      and u.email_confirmed_at is not null
      and u.id <> p_user_id
      and p.linked_user_id is distinct from u.id
    returning u.id as other_id
  loop
    perform public.ensure_mirror_person(r.other_id, p_user_id);
  end loop;
end;
$$;

revoke all on function public.link_people_for_user(uuid) from public, anon, authenticated;

create or replace function public.handle_user_email_verified()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is not null
     and (tg_op = 'INSERT'
          or old.email_confirmed_at is null
          or old.email is distinct from new.email) then
    -- Linking is best-effort: it must never block sign-up or verification.
    begin
      perform public.link_people_for_user(new.id);
    exception when others then
      raise warning 'link_people_for_user(%) failed: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_verified on auth.users;
create trigger on_auth_user_email_verified
after insert or update of email_confirmed_at, email on auth.users
for each row
execute function public.handle_user_email_verified();

-- 5. Owner id on shared rows so a linked person's page can show "you owe".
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
    p.user_id,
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

-- 6. Backfill existing contacts
do $$
declare
  r record;
begin
  for r in
    select distinct u.id
    from auth.users u
    join public.people p on p.email = lower(u.email)
    where u.email_confirmed_at is not null
  loop
    perform public.link_people_for_user(r.id);
  end loop;
end;
$$;
