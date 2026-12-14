import type { TransactionRecord } from "@/lib/types/finance";

type SpendInput = Pick<
  TransactionRecord,
  "kind" | "amount" | "shares" | "returns" | "settlements"
>;

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

/** Sum of merchant returns/refunds recorded against an expense. */
export function returnedTotal(tx: Pick<TransactionRecord, "kind" | "returns">): number {
  if (tx.kind !== "expense" || !tx.returns?.length) return 0;
  return roundCurrency(
    tx.returns.reduce((sum, r) => sum + Number(r.amount || 0), 0),
  );
}

/**
 * Sum of people's shares on an expense that have been paid back (settled),
 * supporting both partial settlement logs (`settlements`) and legacy
 * `shares.settled_at` rows.
 */
export function settledShareTotal(tx: SpendInput): number {
  if (tx.kind !== "expense") return 0;
  if (tx.settlements && tx.settlements.length > 0) {
    return roundCurrency(
      tx.settlements.reduce((sum, s) => sum + Number(s.amount || 0), 0),
    );
  }
  if (!tx.shares?.length) return 0;
  return roundCurrency(
    tx.shares.reduce((sum, s) => {
      if (!s.settled_at) return sum;
      const returnedForPerson = (tx.returns ?? []).reduce((rSum, r) => {
        const hit = r.allocations.find((a) => a.person_id === s.person_id);
        return rSum + Number(hit?.amount ?? 0);
      }, 0);
      const net = Math.max(0, Number(s.share_amount || 0) - returnedForPerson);
      return sum + net;
    }, 0),
  );
}

/** Per-person share breakdown accounting for returns and partial settlements. */
export function getPersonShareBreakdown(
  tx: Pick<TransactionRecord, "shares" | "returns" | "settlements">,
  personId: string,
): {
  originalShare: number;
  returned: number;
  netShare: number;
  settled: number;
  remaining: number;
} {
  const share = tx.shares?.find((s) => s.person_id === personId);
  const originalShare = roundCurrency(Number(share?.share_amount ?? 0));
  const returned = roundCurrency(
    (tx.returns ?? []).reduce((sum, r) => {
      const hit = r.allocations.find((a) => a.person_id === personId);
      return sum + Number(hit?.amount ?? 0);
    }, 0),
  );
  const netShare = Math.max(0, roundCurrency(originalShare - returned));
  const settled = tx.settlements
    ? roundCurrency(
        tx.settlements
          .filter((s) => s.person_id === personId)
          .reduce((sum, s) => sum + Number(s.amount || 0), 0),
      )
    : share?.settled_at
      ? netShare
      : 0;
  const remaining = roundCurrency(netShare - settled);
  return { originalShare, returned, netShare, settled, remaining };
}

/**
 * What this transaction actually costs you. For expenses that is the amount
 * minus returns/refunds and minus shares other people have settled; unsettled
 * shares still count since you fronted the money. Income/transfers are returned
 * unchanged. The single source of truth for every spend total in the app.
 */
export function getSpendAmount(tx: SpendInput): number {
  const amount = Number(tx.amount);
  if (!Number.isFinite(amount)) return 0;
  if (tx.kind !== "expense") return amount;
  return Math.max(
    0,
    roundCurrency(amount - returnedTotal(tx) - settledShareTotal(tx)),
  );
}
