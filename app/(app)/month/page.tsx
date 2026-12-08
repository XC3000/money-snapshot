import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MonthView } from "@/components/features/month/month-view";
import { Skeleton } from "@/components/ui/skeleton";
import { formatLocalDateISO } from "@/lib/analytics/dashboard";
import { parseMonthParam } from "@/lib/analytics/month";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";

async function MonthOverview({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const params = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const now = new Date();
  const todayIso = formatLocalDateISO(now);
  const monthContext = parseMonthParam(params.month, now);

  const [categoriesRes, transactionsRes] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, kind, icon, color, is_default")
      .eq("user_id", user.id),
    supabase
      .from("transactions")
      .select(
        "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
      )
      .eq("user_id", user.id)
      .gte("occurred_on", monthContext.prevMonthStartISO)
      .lte("occurred_on", monthContext.monthEndISO)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  const categories: CategoryRecord[] =
    !categoriesRes.error && categoriesRes.data ? categoriesRes.data : [];

  const transactions: TransactionRecord[] = (
    !transactionsRes.error && transactionsRes.data ? transactionsRes.data : []
  ).map((row) => ({
    ...row,
    amount: Number(row.amount),
  }));

  return (
    <MonthView
      initialTransactions={transactions}
      categories={categories}
      monthContext={monthContext}
      todayIso={todayIso}
    />
  );
}

export default function MonthPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5">
          <Skeleton className="h-12 w-56" />
          <Skeleton className="h-12 w-full rounded-full" />
          <Skeleton className="h-96 w-full rounded-3xl" />
          <Skeleton className="h-44 w-full rounded-3xl" />
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      }
    >
      <MonthOverview searchParams={searchParams} />
    </Suspense>
  );
}
