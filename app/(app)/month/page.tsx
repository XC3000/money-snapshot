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
import { MonthView } from "@/components/features/month/month-view";
import { Skeleton } from "@/components/ui/skeleton";
import { formatLocalDateISO } from "@/lib/analytics/dashboard";
import { parseMonthParam } from "@/lib/analytics/month";

async function MonthOverview({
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
    <MonthView
      initialTransactions={transactions}
      categories={shellData.categories}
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
