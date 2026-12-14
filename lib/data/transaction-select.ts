import type {
  TransactionRecord,
  TransactionReturn,
  TransactionShare,
  TransactionShareSettlement,
} from "@/lib/types/finance";

/** Column list for transactions, including tagged people, returns, and settlements. */
export const TRANSACTION_SELECT =
  "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at, transaction_people(person_id, share_amount, settled_at), transaction_returns(id, account_id, amount, occurred_at, note, transaction_return_shares(person_id, amount)), transaction_share_settlements(id, person_id, amount, settled_at, note)";

interface RawShare {
  person_id: string;
  share_amount: number | string;
  settled_at: string | null;
}

interface RawReturnShare {
  person_id: string;
  amount: number | string;
}

interface RawReturn {
  id: string;
  account_id: string;
  amount: number | string;
  occurred_at: string;
  note: string | null;
  transaction_return_shares?: RawReturnShare[] | null;
}

interface RawSettlement {
  id: string;
  person_id: string;
  amount: number | string;
  settled_at: string;
  note: string | null;
}

type RawTransactionRow = Omit<
  TransactionRecord,
  "amount" | "shares" | "returns" | "settlements"
> & {
  amount: number | string;
  transaction_people?: RawShare[] | null;
  transaction_returns?: RawReturn[] | null;
  transaction_share_settlements?: RawSettlement[] | null;
};

/** Normalise a Supabase transaction row (numeric strings → numbers, shares, returns, settlements). */
export function normalizeTransactionRow(row: RawTransactionRow): TransactionRecord {
  const {
    transaction_people,
    transaction_returns,
    transaction_share_settlements,
    ...rest
  } = row;
  const shares: TransactionShare[] = (transaction_people ?? []).map((s) => ({
    person_id: s.person_id,
    share_amount: Number(s.share_amount),
    settled_at: s.settled_at,
  }));
  const returns: TransactionReturn[] = (transaction_returns ?? [])
    .map((r) => ({
      id: r.id,
      account_id: r.account_id,
      amount: Number(r.amount),
      occurred_at: r.occurred_at,
      note: r.note,
      allocations: (r.transaction_return_shares ?? []).map((a) => ({
        person_id: a.person_id,
        amount: Number(a.amount),
      })),
    }))
    .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
  const settlements: TransactionShareSettlement[] = (
    transaction_share_settlements ?? []
  )
    .map((s) => ({
      id: s.id,
      person_id: s.person_id,
      amount: Number(s.amount),
      settled_at: s.settled_at,
      note: s.note,
    }))
    .sort((a, b) => a.settled_at.localeCompare(b.settled_at));

  return {
    ...rest,
    amount: Number(row.amount),
    shares,
    returns,
    settlements,
  };
}
