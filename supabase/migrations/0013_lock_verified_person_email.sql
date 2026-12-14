-- Prevent changing a person's email once they have verified their email on
-- Paisa (via password sign-up verification, Gmail sign-up, or Google OAuth).

create or replace function public.people_lock_verified_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_verified uuid;
begin
  if lower(coalesce(new.email, '')) is distinct from lower(coalesce(old.email, '')) then
    v_existing_verified := public.verified_user_id_for_email(old.email);
    if v_existing_verified = old.user_id then
      v_existing_verified := null;
    end if;

    if old.linked_user_id is not null or v_existing_verified is not null then
      raise exception 'Email cannot be changed once this person is verified on Paisa.'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists people_lock_verified_email on public.people;
create trigger people_lock_verified_email
before update of email on public.people
for each row
execute function public.people_lock_verified_email();

notify pgrst, 'reload schema';
