-- Duplicate protection for SMS / email bank-alert imports.
-- `import_fingerprint` is a content hash of a parsed alert (bank, last4, kind,
-- amount, date, time, payee). Re-pasting the same alert is detected and skipped.
-- Manual / Quick Add transactions keep it NULL, so they are never affected.

alter table public.transactions
  add column if not exists import_fingerprint text;

create unique index if not exists transactions_user_import_fingerprint_uidx
  on public.transactions (user_id, import_fingerprint)
  where import_fingerprint is not null;
