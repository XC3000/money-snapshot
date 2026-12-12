import { Suspense } from "react";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import {
  getCachedMonthTransactions,
  getCachedShellData,
} from "@/lib/data/finance-cache";
import { getRequestNow } from "@/lib/data/request-time";
import { getSharedWithMe } from "@/lib/data/shared-with-me";
import {
  mergeSettledSharedTransactions,
  settledSharedToTransactions,
} from "@/lib/analytics/shared-spend";
import { formatLocalDateISO } from "@/lib/analytics/dashboard";
import { parseMonthParam } from "@/lib/analytics/month";
import { SplitCatchView } from "@/components/features/budget-split/split-catch-view";
import { Skeleton } from "@/components/ui/skeleton";

async function SplitOverview({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const [params, session, nowMs] = await Promise.all([
    searchParams,
    requireAuthSession(),
    getRequestNow(),
  ]);

  const now = new Date(nowMs);
  const todayIso = formatLocalDateISO(now);
  const monthContext = parseMonthParam(params.month, now);

  const [shellData, ownedTransactions, sharedRows] = await Promise.all([
    getCachedShellData(session.userId, session.accessToken),
    getCachedMonthTransactions(
      session.userId,
      session.accessToken,
      monthContext.prevMonthStartISO,
      monthContext.monthEndISO,
    ),
    getSharedWithMe(),
  ]);

  const transactions = mergeSettledSharedTransactions(
    ownedTransactions,
    settledSharedToTransactions(sharedRows, shellData.categories),
    {
      fromIso: monthContext.prevMonthStartISO,
      toIso: monthContext.monthEndISO,
    },
  );

  return (
    <SplitCatchView
      initialTransactions={transactions}
      categories={shellData.categories}
      monthContext={monthContext}
      todayIso={todayIso}
    />
  );
}

export default function SplitPage({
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
          <Skeleton className="h-64 w-full rounded-3xl" />
          <Skeleton className="h-52 w-full rounded-3xl" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-32 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      }
    >
      <SplitOverview searchParams={searchParams} />
    </Suspense>
  );
}
