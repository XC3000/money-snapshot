import { Suspense } from "react";
import { formatLocalDateISO } from "@/lib/analytics/dashboard";
import { parseMonthParam } from "@/lib/analytics/month";
import { getCachedTransactionsMonth } from "@/lib/data/finance-cache";
import { getRequestNow } from "@/lib/data/request-time";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import { createClient } from "@/lib/supabase/server";
import { TransactionsView } from "@/components/features/transactions/transactions-view";
import { Skeleton } from "@/components/ui/skeleton";
import type { TransactionRecord } from "@/lib/types/finance";

const PAGE_SIZE = 30;

interface TransactionsSearchParams {
  month?: string;
  scope?: string;
  q?: string;
  type?: string;
  account?: string;
  category?: string;
  from?: string;
  to?: string;
  page?: string;
}

async function TransactionsData({
  searchParams,
}: {
  searchParams: Promise<TransactionsSearchParams>;
}) {
  const [params, session, nowMs] = await Promise.all([
    searchParams,
    requireAuthSession(),
    getRequestNow(),
  ]);
  const currentPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const isAllTime =
    params.scope === "all" || Boolean(params.from || params.to);

  const now = new Date(nowMs);
  const todayIso = formatLocalDateISO(now);
  const monthContext = parseMonthParam(params.month, now);

  if (!isAllTime) {
    const transactions = await getCachedTransactionsMonth(
      session.userId,
      session.accessToken,
      monthContext.monthStartISO,
      monthContext.monthEndISO,
    );

    return (
      <TransactionsView
        initialTransactions={transactions}
        totalCount={transactions.length}
        currentPage={currentPage}
        pageSize={PAGE_SIZE}
        monthContext={monthContext}
        isAllTime={false}
        todayIso={todayIso}
      />
    );
  }

  const supabase = await createClient();
  let query = supabase
    .from("transactions")
    .select(
      "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
      { count: "exact" },
    )
    .eq("user_id", session.userId)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (
    params.type === "income" ||
    params.type === "expense" ||
    params.type === "transfer"
  ) {
    query = query.eq("kind", params.type);
  }
  if (params.account && params.account !== "all") {
    query = query.or(
      `account_id.eq.${params.account},transfer_account_id.eq.${params.account}`,
    );
  }
  if (params.category && params.category !== "all") {
    query = query.eq("category_id", params.category);
  }
  if (params.from) {
    query = query.gte("occurred_on", params.from);
  }
  if (params.to) {
    query = query.lte("occurred_on", params.to);
  }
  if (params.q?.trim()) {
    const safeQ = params.q.trim().replace(/[,()]/g, " ").trim();
    if (safeQ) {
      query = query.or(`title.ilike.%${safeQ}%,description.ilike.%${safeQ}%`);
    }
  }

  const fromIdx = (currentPage - 1) * PAGE_SIZE;
  const toIdx = fromIdx + PAGE_SIZE - 1;
  const { data, count } = await query.range(fromIdx, toIdx);

  const transactions: TransactionRecord[] = (data ?? []).map((row) => ({
    ...row,
    amount: Number(row.amount),
  }));

  return (
    <TransactionsView
      initialTransactions={transactions}
      totalCount={count ?? transactions.length}
      currentPage={currentPage}
      pageSize={PAGE_SIZE}
      monthContext={monthContext}
      isAllTime={true}
      todayIso={todayIso}
    />
  );
}

export default function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<TransactionsSearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-56" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      }
    >
      <TransactionsData searchParams={searchParams} />
    </Suspense>
  );
}
