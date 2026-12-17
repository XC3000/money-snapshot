-- Client-generated idempotency key for optimistic transaction inserts so
-- automatic retries and local outbox recovery never create duplicate rows.

alter table public.transactions
  add column if not exists client_request_id uuid;

create unique index if not exists transactions_user_client_request_id_uidx
  on public.transactions (user_id, client_request_id)
  where client_request_id is not null;

notify pgrst, 'reload schema';
