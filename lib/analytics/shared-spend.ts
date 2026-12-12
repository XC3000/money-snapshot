import type {
  CategoryRecord,
  SharedExpenseForMe,
  TransactionRecord,
} from "@/lib/types/finance";

function toLocalDateISO(timestamp: string, fallbackIso: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return fallbackIso;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * Convert shares that another user has marked settled into read-only expense
 * transactions for the tagged user so their dashboard, ledger, and totals
 * automatically debit what they paid.
 */
export function settledSharedToTransactions(
  sharedRows: SharedExpenseForMe[],
  userCategories: CategoryRecord[],
): TransactionRecord[] {
  const expenseCategories = userCategories.filter((c) => c.kind === "expense");
  const categoryByName = new Map<string, CategoryRecord>();
  for (const cat of expenseCategories) {
    const key = cat.name.trim().toLowerCase();
    if (key && !categoryByName.has(key)) {
      categoryByName.set(key, cat);
    }
  }

  const out: TransactionRecord[] = [];
  for (const row of sharedRows) {
    if (!row.settled_at) continue;
    const shareAmount = Math.round(Number(row.share_amount) * 100) / 100;
    if (!Number.isFinite(shareAmount) || shareAmount <= 0) continue;

    const matchedCategory = row.category_name
      ? categoryByName.get(row.category_name.trim().toLowerCase())
      : undefined;

    out.push({
      id: `shared-${row.share_id}`,
      account_id: "",
      category_id: matchedCategory?.id ?? null,
      kind: "expense",
      amount: shareAmount,
      occurred_on: toLocalDateISO(row.settled_at, row.occurred_on),
      title: row.title?.trim()
        ? row.title.trim()
        : (row.category_name ?? `Shared expense with ${row.owner_name}`),
      description: null,
      transfer_account_id: null,
      created_at: row.settled_at,
      shared_settlement: {
        share_id: row.share_id,
        owner_name: row.owner_name,
        category_name: row.category_name,
        original_occurred_on: row.occurred_on,
        original_total_amount: Number(row.total_amount),
        settled_at: row.settled_at,
      },
    });
  }
  return out;
}

export interface MergeSharedOptions {
  fromIso?: string;
  toIso?: string;
  type?: string;
  accountId?: string;
  categoryId?: string;
  personId?: string;
  query?: string;
}

/**
 * Filter settled shared transactions according to active ledger/window filters
 * and merge them with the user's own transactions sorted newest-first.
 */
export function mergeSettledSharedTransactions(
  owned: TransactionRecord[],
  settledShared: TransactionRecord[],
  options?: MergeSharedOptions,
): TransactionRecord[] {
  const {
    fromIso,
    toIso,
    type,
    accountId,
    categoryId,
    personId,
    query,
  } = options ?? {};

  // Settled shared expenses aren't tied to a local account or local contact.
  const excludedByScope =
    (accountId && accountId !== "all") ||
    (personId && personId !== "all") ||
    (type && type !== "all" && type !== "expense");

  if (excludedByScope) {
    return owned;
  }

  const normalizedQuery = query?.trim().toLowerCase() ?? "";

  const matchingShared = settledShared.filter((tx) => {
    if (fromIso && tx.occurred_on < fromIso) return false;
    if (toIso && tx.occurred_on > toIso) return false;
    if (categoryId && categoryId !== "all" && tx.category_id !== categoryId) {
      return false;
    }
    if (normalizedQuery) {
      const meta = tx.shared_settlement;
      const haystack = `${tx.title ?? ""} ${meta?.owner_name ?? ""} ${meta?.category_name ?? ""}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });

  if (matchingShared.length === 0) {
    return owned;
  }

  return [...owned, ...matchingShared].sort(
    (a, b) =>
      b.occurred_on.localeCompare(a.occurred_on) ||
      b.created_at.localeCompare(a.created_at),
  );
}
