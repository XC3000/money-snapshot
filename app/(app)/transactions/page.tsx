import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TransactionsView } from "@/components/features/transactions/transactions-view";
import { Skeleton } from "@/components/ui/skeleton";
import type { TransactionRecord } from "@/lib/types/finance";

const PAGE_SIZE = 30;

async function TransactionsData({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    type?: string;
    account?: string;
    category?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;
  const currentPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let query = supabase
    .from("transactions")
    .select(
      "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
      { count: "exact" },
    )
    .eq("user_id", user.id)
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
    />
  );
}

export default function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    type?: string;
    account?: string;
    category?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-56" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      }
    >
      <TransactionsData searchParams={searchParams} />
    </Suspense>
  );
}
