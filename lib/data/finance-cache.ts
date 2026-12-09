import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import type {
  AccountRecord,
  ActivityLogRecord,
  CategoryRecord,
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
  appLock: { enabled: boolean; relockSeconds: number };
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
  const [profileRes, accountsRes, categoriesRes, lockRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("account_balances")
      .select(
        "id, name, type, opening_balance, current_balance, archived, created_at",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, kind, icon, color, is_default")
      .eq("user_id", userId)
      .order("is_default", { ascending: false })
      .order("name", { ascending: true }),
    supabase.rpc("get_app_lock_status"),
  ]);

  const lockRow = (
    !lockRes.error && Array.isArray(lockRes.data) ? lockRes.data[0] : null
  ) as { enabled?: boolean; relock_after_seconds?: number } | null;
  const appLock = {
    enabled: Boolean(lockRow?.enabled),
    relockSeconds: lockRow?.relock_after_seconds ?? 60,
  };

  const displayName = !profileRes.error
    ? (profileRes.data?.display_name ?? null)
    : null;

  const accounts: AccountRecord[] = (
    !accountsRes.error && accountsRes.data ? accountsRes.data : []
  ).map((a) => ({
    ...a,
    opening_balance: Number(a.opening_balance),
    current_balance: Number(a.current_balance),
  }));

  const categories: CategoryRecord[] =
    !categoriesRes.error && categoriesRes.data ? categoriesRes.data : [];

  return { displayName, accounts, categories, appLock };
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
      "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
    )
    .eq("user_id", userId)
    .gte("occurred_on", sixMonthsStartIso)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map((row) => ({ ...row, amount: Number(row.amount) }));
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
      "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
    )
    .eq("user_id", userId)
    .gte("occurred_on", prevMonthStartISO)
    .lte("occurred_on", monthEndISO)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map((row) => ({ ...row, amount: Number(row.amount) }));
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
      "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
    )
    .eq("user_id", userId)
    .gte("occurred_on", monthStartISO)
    .lte("occurred_on", monthEndISO)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data.map((row) => ({ ...row, amount: Number(row.amount) }));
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
