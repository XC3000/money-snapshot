import {
  normalizeTransactionRow,
  TRANSACTION_SELECT,
} from "@/lib/data/transaction-select";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import type {
  AccountRecord,
  ActivityLogRecord,
  CategoryRecord,
  PersonRecord,
  PersonSpendSummary,
  TransactionRecord,
} from "@/lib/types/finance";
import { userTags } from "./cache-tags";

function createCachedSupabaseClient(accessToken: string) {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    },
  );
}

/**
 * Shared user shell data (profile display name, accounts with SQL balances,
 * and sorted categories). Cached per user + token with background SWR revalidation
 * (`revalidate: 60s`, `stale: 300s`) and invalidated immediately on writes via `updateTag`.
 */
export async function getCachedShellData(
  userId: string,
  accessToken: string,
): Promise<{
  displayName: string | null;
  accounts: AccountRecord[];
  categories: CategoryRecord[];
}> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
  cacheTag(
    userTags.shell(userId),
    userTags.profile(userId),
    userTags.accounts(userId),
    userTags.categories(userId),
  );

  const supabase = createCachedSupabaseClient(accessToken);
  const [profileRes, accountsRes, categoriesRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("account_balances")
      .select(
        "id, name, type, opening_balance, current_balance, archived, created_at, is_default",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, kind, icon, color, is_default")
      .eq("user_id", userId)
      .order("is_default", { ascending: false })
      .order("name", { ascending: true }),
  ]);

  const displayName = !profileRes.error
    ? (profileRes.data?.display_name ?? null)
    : null;

  const accounts: AccountRecord[] = (
    !accountsRes.error && accountsRes.data ? accountsRes.data : []
  ).map((a) => ({
    ...a,
    opening_balance: Number(a.opening_balance),
    current_balance: Number(a.current_balance),
    is_default: Boolean(a.is_default),
  }));

  const categories: CategoryRecord[] =
    !categoriesRes.error && categoriesRes.data ? categoriesRes.data : [];

  return { displayName, accounts, categories };
}

/** Cached 6-month transactions window powering `/dashboard` analytics & recent ledger. */
export async function getCachedDashboardTransactions(
  userId: string,
  accessToken: string,
  sixMonthsStartIso: string,
): Promise<TransactionRecord[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
  cacheTag(userTags.transactions(userId));

  const supabase = createCachedSupabaseClient(accessToken);
  const { data, error } = await supabase
    .from("transactions")
    .select(
      TRANSACTION_SELECT,
    )
    .eq("user_id", userId)
    .gte("occurred_on", sixMonthsStartIso)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map(normalizeTransactionRow);
}

/** Cached two-month window (`prevMonthStartISO..monthEndISO`) powering `/month`. */
export async function getCachedMonthTransactions(
  userId: string,
  accessToken: string,
  prevMonthStartISO: string,
  monthEndISO: string,
): Promise<TransactionRecord[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
  cacheTag(userTags.transactions(userId));

  const supabase = createCachedSupabaseClient(accessToken);
  const { data, error } = await supabase
    .from("transactions")
    .select(
      TRANSACTION_SELECT,
    )
    .eq("user_id", userId)
    .gte("occurred_on", prevMonthStartISO)
    .lte("occurred_on", monthEndISO)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map(normalizeTransactionRow);
}

/** Cached single-month transactions powering `/transactions` daily ledger view. */
export async function getCachedTransactionsMonth(
  userId: string,
  accessToken: string,
  monthStartISO: string,
  monthEndISO: string,
): Promise<TransactionRecord[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
  cacheTag(userTags.transactions(userId));

  const supabase = createCachedSupabaseClient(accessToken);
  const { data, error } = await supabase
    .from("transactions")
    .select(
      TRANSACTION_SELECT,
    )
    .eq("user_id", userId)
    .gte("occurred_on", monthStartISO)
    .lte("occurred_on", monthEndISO)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map(normalizeTransactionRow);
}

/** Cached per-category linked item counts aggregated via SQL `get_category_usage()`. */
export async function getCachedCategoryUsage(
  userId: string,
  accessToken: string,
): Promise<Record<string, number>> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
  cacheTag(userTags.transactions(userId), userTags.budgets(userId));

  const supabase = createCachedSupabaseClient(accessToken);
  const { data, error } = await supabase.rpc("get_category_usage");

  const usage: Record<string, number> = {};
  if (error || !Array.isArray(data)) return usage;

  for (const row of data as { category_id: string | null; usage_count: number | string }[]) {
    if (row.category_id) {
      usage[row.category_id] = Number(row.usage_count ?? 0);
    }
  }
  return usage;
}

/** Cached read-only audit/activity log timeline for the authenticated user. */
export async function getCachedActivityLogs(
  userId: string,
  accessToken: string,
  limit = 150,
): Promise<ActivityLogRecord[]> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 15, expire: 3600 });
  cacheTag(userTags.activity(userId));

  const supabase = createCachedSupabaseClient(accessToken);
  const { data, error } = await supabase
    .from("activity_logs")
    .select("id, action, entity_type, entity_id, status, summary, details, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !data) {
    if (error) {
      console.error("[activity_logs] read failed:", error.message);
    }
    return [];
  }
  return data as ActivityLogRecord[];
}

/** Cached people (contacts) for tagging expenses. */
export async function getCachedPeople(
  userId: string,
  accessToken: string,
): Promise<PersonRecord[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
  cacheTag(userTags.people(userId));

  const supabase = createCachedSupabaseClient(accessToken);
  const { data, error } = await supabase
    .from("people")
    .select("id, name, email, archived, created_at, linked_user_id")
    .eq("user_id", userId)
    .order("name", { ascending: true });

  if (error || !data) return [];
  return data as PersonRecord[];
}

/**
 * Cached per-person spend + outstanding share totals via SQL
 * `people_spend_summary(p_from, p_to)`. Pass nulls for all-time.
 */
export async function getCachedPeopleSummary(
  userId: string,
  accessToken: string,
  fromIso: string | null,
  toIso: string | null,
): Promise<PersonSpendSummary[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
  cacheTag(userTags.people(userId), userTags.transactions(userId));

  const supabase = createCachedSupabaseClient(accessToken);
  const { data, error } = await supabase.rpc("people_spend_summary", {
    p_from: fromIso,
    p_to: toIso,
  });

  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).map((r) => ({
    person_id: String(r.person_id),
    expense_count: Number(r.expense_count ?? 0),
    shared_total: Number(r.shared_total ?? 0),
    share_total: Number(r.share_total ?? 0),
    outstanding: Number(r.outstanding ?? 0),
    last_tagged_on: (r.last_tagged_on as string | null) ?? null,
    returned_total: Number(r.returned_total ?? 0),
    settled_total: Number(r.settled_total ?? 0),
  }));
}
