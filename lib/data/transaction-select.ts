import type { TransactionRecord, TransactionShare } from "@/lib/types/finance";

/** Column list for transactions, including tagged people + shares. */
export const TRANSACTION_SELECT =
  "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at, transaction_people(person_id, share_amount, settled_at)";

interface RawShare {
  person_id: string;
  share_amount: number | string;
  settled_at: string | null;
}

type RawTransactionRow = Omit<TransactionRecord, "amount" | "shares"> & {
  amount: number | string;
  transaction_people?: RawShare[] | null;
};

/** Normalise a Supabase transaction row (numeric strings → numbers, shares). */
export function normalizeTransactionRow(row: RawTransactionRow): TransactionRecord {
  const { transaction_people, ...rest } = row;
  const shares: TransactionShare[] = (transaction_people ?? []).map((s) => ({
    person_id: s.person_id,
    share_amount: Number(s.share_amount),
    settled_at: s.settled_at,
  }));
  return { ...rest, amount: Number(row.amount), shares };
}
