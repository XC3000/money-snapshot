-- App lock: account-wide PIN + per-device WebAuthn passkeys.
--
-- Security model
-- - The PIN hash is never readable: `app_lock_settings` has RLS enabled with
--   no policies; every read/write goes through SECURITY DEFINER functions that
--   act on auth.uid() only.
-- - Anything that weakens the lock (change PIN, disable, add a passkey)
--   requires the current PIN *or* a fresh sign-in (JWT `amr` timestamp within
--   10 minutes), checked here in SQL — never trusted from the caller.
-- - Wrong PINs back off: every 5th failure locks verification for 30 s, then
--   60 s, then 5 min.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.app_lock_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  pin_hash text,
  relock_after_seconds integer not null default 60
    check (relock_after_seconds in (0, 60, 300, 900, 3600, 14400)),
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.app_lock_settings enable row level security;
-- Intentionally no policies.

create table if not exists public.app_lock_passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device_label text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index if not exists app_lock_passkeys_user_idx
  on public.app_lock_passkeys (user_id);

alter table public.app_lock_passkeys enable row level security;

-- Owners can list, update (counter / last used) and remove their passkeys.
-- Inserts only via add_app_lock_passkey(), which requires the PIN.
drop policy if exists "app_lock_passkeys_owner_select" on public.app_lock_passkeys;
create policy "app_lock_passkeys_owner_select" on public.app_lock_passkeys
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "app_lock_passkeys_owner_update" on public.app_lock_passkeys;
create policy "app_lock_passkeys_owner_update" on public.app_lock_passkeys
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "app_lock_passkeys_owner_delete" on public.app_lock_passkeys;
create policy "app_lock_passkeys_owner_delete" on public.app_lock_passkeys
  for delete to authenticated using (user_id = auth.uid());

grant select, update, delete on public.app_lock_passkeys to authenticated;

-- ---------------------------------------------------------------------------
-- Helpers (not callable by clients)
-- ---------------------------------------------------------------------------

-- True when the current JWT comes from an interactive sign-in within the window.
create or replace function public._app_lock_recent_auth(window_seconds integer)
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(
    (
      select max((elem ->> 'timestamp')::bigint)
      from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as elem
      where elem ->> 'method' not in ('token_refresh', 'anonymous')
    ) > extract(epoch from now())::bigint - window_seconds,
    false
  );
$$;

-- Checks a PIN with attempt counting + backoff. Returns ok / attempts left / wait.
create or replace function public._app_lock_check_pin(p_user uuid, p_pin text)
returns table (ok boolean, attempts_left integer, locked_until timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s public.app_lock_settings%rowtype;
  next_failed integer;
  wait interval;
begin
  select * into s from public.app_lock_settings where user_id = p_user for update;
  if not found or s.pin_hash is null then
    return query select false, 0, null::timestamptz;
    return;
  end if;

  if s.locked_until is not null and s.locked_until > now() then
    return query select false, 0, s.locked_until;
    return;
  end if;

  if p_pin ~ '^\d{4,6}$' and extensions.crypt(p_pin, s.pin_hash) = s.pin_hash then
    update public.app_lock_settings
      set failed_attempts = 0, locked_until = null
      where user_id = p_user;
    return query select true, 5, null::timestamptz;
    return;
  end if;

  next_failed := s.failed_attempts + 1;
  if next_failed % 5 = 0 then
    wait := case
      when next_failed / 5 = 1 then interval '30 seconds'
      when next_failed / 5 = 2 then interval '1 minute'
      else interval '5 minutes'
    end;
    update public.app_lock_settings
      set failed_attempts = next_failed, locked_until = now() + wait
      where user_id = p_user;
    return query select false, 0, now() + wait;
  else
    update public.app_lock_settings
      set failed_attempts = next_failed, locked_until = null
      where user_id = p_user;
    return query select false, 5 - (next_failed % 5), null::timestamptz;
  end if;
end;
$$;

revoke all on function public._app_lock_recent_auth(integer) from public, anon, authenticated;
revoke all on function public._app_lock_check_pin(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public API (authenticated users, acting on themselves only)
-- ---------------------------------------------------------------------------

create or replace function public.get_app_lock_status()
returns table (
  enabled boolean,
  relock_after_seconds integer,
  has_pin boolean,
  locked_until timestamptz,
  recent_auth boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(s.enabled, false),
    coalesce(s.relock_after_seconds, 60),
    coalesce(s.pin_hash is not null, false),
    s.locked_until,
    public._app_lock_recent_auth(600)
  from (select auth.uid() as uid) me
  left join public.app_lock_settings s on s.user_id = me.uid
  where me.uid is not null;
$$;

create or replace function public.verify_app_lock_pin(pin text)
returns table (ok boolean, attempts_left integer, locked_until timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  return query select * from public._app_lock_check_pin(auth.uid(), pin);
end;
$$;

-- Turns the lock on with a new PIN. Only allowed while the lock is off.
create or replace function public.enable_app_lock(new_pin text, relock_seconds integer default 60)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if new_pin !~ '^\d{4,6}$' then
    raise exception 'invalid_pin_format';
  end if;
  if exists (
    select 1 from public.app_lock_settings where user_id = auth.uid() and enabled
  ) then
    raise exception 'already_enabled';
  end if;

  insert into public.app_lock_settings (
    user_id, enabled, pin_hash, relock_after_seconds, failed_attempts, locked_until, updated_at
  )
  values (
    auth.uid(), true, extensions.crypt(new_pin, extensions.gen_salt('bf', 10)),
    relock_seconds, 0, null, now()
  )
  on conflict (user_id) do update set
    enabled = true,
    pin_hash = excluded.pin_hash,
    relock_after_seconds = excluded.relock_after_seconds,
    failed_attempts = 0,
    locked_until = null,
    updated_at = now();
end;
$$;

-- Changes the PIN. Needs the current PIN, or a sign-in within 10 minutes
-- (the "forgot PIN → sign out → sign in" recovery path).
create or replace function public.change_app_lock_pin(current_pin text, new_pin text)
returns table (ok boolean, attempts_left integer, locked_until timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  chk record;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if new_pin !~ '^\d{4,6}$' then
    raise exception 'invalid_pin_format';
  end if;

  if not public._app_lock_recent_auth(600) then
    select * into chk from public._app_lock_check_pin(auth.uid(), coalesce(current_pin, ''));
    if not chk.ok then
      return query select false, chk.attempts_left, chk.locked_until;
      return;
    end if;
  end if;

  update public.app_lock_settings
    set pin_hash = extensions.crypt(new_pin, extensions.gen_salt('bf', 10)),
        failed_attempts = 0,
        locked_until = null,
        updated_at = now()
    where user_id = auth.uid();
  return query select true, 5, null::timestamptz;
end;
$$;

-- Turns the lock off. Needs the PIN or a sign-in within 10 minutes.
create or replace function public.disable_app_lock(pin text)
returns table (ok boolean, attempts_left integer, locked_until timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  chk record;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public._app_lock_recent_auth(600) then
    select * into chk from public._app_lock_check_pin(auth.uid(), coalesce(pin, ''));
    if not chk.ok then
      return query select false, chk.attempts_left, chk.locked_until;
      return;
    end if;
  end if;

  update public.app_lock_settings
    set enabled = false, updated_at = now()
    where user_id = auth.uid();
  delete from public.app_lock_passkeys where user_id = auth.uid();
  return query select true, 5, null::timestamptz;
end;
$$;

-- Relock delay is not security-weakening on its own (unlock is still
-- required), so no PIN is needed.
create or replace function public.set_app_lock_relock(seconds integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  update public.app_lock_settings
    set relock_after_seconds = seconds, updated_at = now()
    where user_id = auth.uid();
end;
$$;

-- Registers a passkey after the server verified the WebAuthn attestation.
-- Requires the PIN (or a fresh sign-in) so a stolen session token alone
-- can't add an attacker-controlled authenticator.
create or replace function public.add_app_lock_passkey(
  pin text,
  p_credential_id text,
  p_public_key text,
  p_counter bigint,
  p_transports text[],
  p_device_label text
)
returns table (ok boolean, attempts_left integer, locked_until timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  chk record;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (
    select 1 from public.app_lock_settings where user_id = auth.uid() and enabled
  ) then
    raise exception 'lock_not_enabled';
  end if;
  if not public._app_lock_recent_auth(600) then
    select * into chk from public._app_lock_check_pin(auth.uid(), coalesce(pin, ''));
    if not chk.ok then
      return query select false, chk.attempts_left, chk.locked_until;
      return;
    end if;
  end if;

  insert into public.app_lock_passkeys (
    user_id, credential_id, public_key, counter, transports, device_label
  )
  values (
    auth.uid(), p_credential_id, p_public_key, coalesce(p_counter, 0),
    coalesce(p_transports, '{}'), left(coalesce(p_device_label, 'This device'), 60)
  );
  return query select true, 5, null::timestamptz;
end;
$$;

revoke all on function public.get_app_lock_status() from public, anon;
revoke all on function public.verify_app_lock_pin(text) from public, anon;
revoke all on function public.enable_app_lock(text, integer) from public, anon;
revoke all on function public.change_app_lock_pin(text, text) from public, anon;
revoke all on function public.disable_app_lock(text) from public, anon;
revoke all on function public.set_app_lock_relock(integer) from public, anon;
revoke all on function public.add_app_lock_passkey(text, text, text, bigint, text[], text) from public, anon;

grant execute on function public.get_app_lock_status() to authenticated;
grant execute on function public.verify_app_lock_pin(text) to authenticated;
grant execute on function public.enable_app_lock(text, integer) to authenticated;
grant execute on function public.change_app_lock_pin(text, text) to authenticated;
grant execute on function public.disable_app_lock(text) to authenticated;
grant execute on function public.set_app_lock_relock(integer) to authenticated;
grant execute on function public.add_app_lock_passkey(text, text, text, bigint, text[], text) to authenticated;
