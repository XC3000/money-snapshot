import {
  normalizeTransactionRow,
  TRANSACTION_SELECT,
} from "@/lib/data/transaction-select";
import { Suspense } from "react";
import { formatLocalDateISO } from "@/lib/analytics/dashboard";
import { parseMonthParam } from "@/lib/analytics/month";
import {
  getCachedShellData,
  getCachedTransactionsMonth,
} from "@/lib/data/finance-cache";
import { getRequestNow } from "@/lib/data/request-time";
import { getSharedWithMe } from "@/lib/data/shared-with-me";
import {
  mergeSettledSharedTransactions,
  settledSharedToTransactions,
} from "@/lib/analytics/shared-spend";
import { SharedWithMePanel } from "@/components/features/people/shared-with-me-panel";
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
  person?: string;
  from?: string;
  to?: string;
  page?: string;
}

async function TransactionsData({
  searchParams,
}: {
  searchParams: Promise<TransactionsSearchParams>;
}) {
  const [params, session, nowMs, sharedRows] = await Promise.all([
    searchParams,
    requireAuthSession(),
    getRequestNow(),
    getSharedWithMe(),
  ]);
  const shellData = await getCachedShellData(
    session.userId,
    session.accessToken,
  );
  const settledShared = settledSharedToTransactions(
    sharedRows,
    shellData.categories,
  );
  const currentPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const isAllTime =
    params.scope === "all" ||
    Boolean(params.from || params.to) ||
    Boolean(params.person && params.person !== "all");

  const now = new Date(nowMs);
  const todayIso = formatLocalDateISO(now);
  const monthContext = parseMonthParam(params.month, now);

  // Expenses others tagged this user on, scoped like the list (read-only).
  const sharedFrom = isAllTime ? (params.from ?? "") : monthContext.monthStartISO;
  const sharedTo = isAllTime ? (params.to ?? "") : monthContext.monthEndISO;
  const sharedInScope = sharedRows.filter(
    (r) =>
      (!sharedFrom || r.occurred_on >= sharedFrom) &&
      (!sharedTo || r.occurred_on <= sharedTo),
  );
  const sharedSlot =
    sharedInScope.length > 0 && currentPage === 1 ? (
      <SharedWithMePanel rows={sharedInScope} limit={5} />
    ) : null;

  if (!isAllTime) {
    const ownedTransactions = await getCachedTransactionsMonth(
      session.userId,
      session.accessToken,
      monthContext.monthStartISO,
      monthContext.monthEndISO,
    );
    const transactions = mergeSettledSharedTransactions(
      ownedTransactions,
      settledShared,
      {
        fromIso: monthContext.monthStartISO,
        toIso: monthContext.monthEndISO,
      },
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
        sharedSlot={sharedSlot}
      />
    );
  }

  const supabase = await createClient();
  let query = supabase
    .from("transactions")
    .select(
      TRANSACTION_SELECT,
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
  if (params.person && params.person !== "all") {
    const { data: tagged } = await supabase
      .from("transaction_people")
      .select("transaction_id")
      .eq("user_id", session.userId)
      .eq("person_id", params.person);
    const ids = (tagged ?? []).map((r) => r.transaction_id as string);
    query = query.in(
      "id",
      ids.length ? ids : ["00000000-0000-0000-0000-000000000000"],
    );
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

  const ownedTransactions: TransactionRecord[] = (data ?? []).map(
    normalizeTransactionRow,
  );

  const filterOpts = {
    fromIso: params.from,
    toIso: params.to,
    type: params.type,
    accountId: params.account,
    categoryId: params.category,
    personId: params.person,
    query: params.q,
  };
  const matchingSharedCount =
    mergeSettledSharedTransactions([], settledShared, filterOpts).length;
  const transactions =
    currentPage === 1
      ? mergeSettledSharedTransactions(
          ownedTransactions,
          settledShared,
          filterOpts,
        )
      : ownedTransactions;

  return (
    <TransactionsView
      initialTransactions={transactions}
      totalCount={(count ?? ownedTransactions.length) + matchingSharedCount}
      currentPage={currentPage}
      pageSize={PAGE_SIZE}
      monthContext={monthContext}
      isAllTime={true}
      todayIso={todayIso}
      sharedSlot={sharedSlot}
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
