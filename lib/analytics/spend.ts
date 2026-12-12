import type { TransactionRecord } from "@/lib/types/finance";

type SpendInput = Pick<TransactionRecord, "kind" | "amount" | "shares">;

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

/** Sum of people's shares on an expense that have been paid back (settled). */
export function settledShareTotal(tx: SpendInput): number {
  if (tx.kind !== "expense" || !tx.shares?.length) return 0;
  return roundCurrency(
    tx.shares.reduce(
      (sum, s) => (s.settled_at ? sum + Number(s.share_amount || 0) : sum),
      0,
    ),
  );
}

/**
 * What this transaction actually costs you. For expenses that is the amount
 * minus shares other people have settled; unsettled shares still count since
 * you fronted the money. Income/transfers are returned unchanged.
 * The single source of truth for every spend total in the app.
 */
export function getSpendAmount(tx: SpendInput): number {
  const amount = Number(tx.amount);
  if (!Number.isFinite(amount)) return 0;
  if (tx.kind !== "expense") return amount;
  return Math.max(0, roundCurrency(amount - settledShareTotal(tx)));
}
