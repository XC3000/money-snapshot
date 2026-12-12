import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import {
  getCachedDashboardTransactions,
  getCachedPeopleSummary,
  getCachedShellData,
} from "@/lib/data/finance-cache";
import { getRequestNow } from "@/lib/data/request-time";
import { getSharedWithMe } from "@/lib/data/shared-with-me";
import {
  mergeSettledSharedTransactions,
  settledSharedToTransactions,
} from "@/lib/analytics/shared-spend";
import { SharedWithMePanel } from "@/components/features/people/shared-with-me-panel";
import { DashboardSplitCard } from "@/components/features/dashboard/dashboard-split-card";
import { IncomeVsExpenseCard } from "@/components/features/dashboard/income-vs-expense-card";
import { MonthAtAGlanceCard } from "@/components/features/dashboard/month-at-a-glance-card";
import { RecentTransactionsPanel } from "@/components/features/dashboard/recent-transactions-panel";
import { SpendVelocityCard } from "@/components/features/dashboard/spend-velocity-card";
import { SpendingByCategoryCard } from "@/components/features/dashboard/spending-by-category-card";
import { SpendingPaceCard } from "@/components/features/dashboard/spending-pace-card";
import { TopPeopleCard } from "@/components/features/dashboard/top-people-card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import {
  computeDashboardMetrics,
  formatLocalDateISO,
  getSixMonthWindowStartISO,
} from "@/lib/analytics/dashboard";

async function DashboardOverview() {
  const [session, nowMs] = await Promise.all([
    requireAuthSession(),
    getRequestNow(),
  ]);
  const now = new Date(nowMs);
  const todayIso = formatLocalDateISO(now);
  const sixMonthsStartIso = getSixMonthWindowStartISO(now);

  const monthStartIso = formatLocalDateISO(
    new Date(now.getFullYear(), now.getMonth(), 1),
  );
  const monthEndIso = formatLocalDateISO(
    new Date(now.getFullYear(), now.getMonth() + 1, 0),
  );

  const [shellData, windowTransactions, monthPeople, allTimePeople, sharedRows] =
    await Promise.all([
      getCachedShellData(session.userId, session.accessToken),
      getCachedDashboardTransactions(
        session.userId,
        session.accessToken,
        sixMonthsStartIso,
      ),
      getCachedPeopleSummary(
        session.userId,
        session.accessToken,
        monthStartIso,
        monthEndIso,
      ),
      getCachedPeopleSummary(session.userId, session.accessToken, null, null),
      getSharedWithMe(),
    ]);
  const totalOutstanding = allTimePeople.reduce(
    (sum, p) => sum + p.outstanding,
    0,
  );

  const { displayName, categories } = shellData;
  const settledShared = settledSharedToTransactions(sharedRows, categories);
  const effectiveWindowTransactions = mergeSettledSharedTransactions(
    windowTransactions,
    settledShared,
    { fromIso: sixMonthsStartIso },
  );
  const metrics = computeDashboardMetrics(
    effectiveWindowTransactions,
    categories,
    now,
  );
  const recentTransactions = effectiveWindowTransactions.slice(0, 8);

  const firstName =
    displayName?.split(" ")[0] || session.email?.split("@")[0] || "friend";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`Namaste, ${firstName}`}
        title={`Your money in ${metrics.monthName}`}
        action={
          <Link
            href="/month"
            prefetch={true}
            className="press inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            Open month view
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />

      <MonthAtAGlanceCard
        monthName={metrics.monthName}
        metrics={metrics.atAGlance}
      />

      <SharedWithMePanel rows={sharedRows} title="Shared with you" limit={3} />

      <DashboardSplitCard
        transactions={windowTransactions}
        categories={categories}
        todayIso={todayIso}
        monthName={metrics.monthName}
      />

      <SpendVelocityCard
        monthShort={metrics.monthShort}
        prevMonthShort={metrics.prevMonthShort}
        dayOfMonth={metrics.dayOfMonth}
        daysInMonth={metrics.daysInMonth}
        velocity={metrics.velocity}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <SpendingByCategoryCard
          monthName={metrics.monthName}
          totalSpent={metrics.atAGlance.spent}
          items={metrics.spendingByCategory}
        />

        <SpendingPaceCard
          monthShort={metrics.monthShort}
          prevMonthShort={metrics.prevMonthShort}
          data={metrics.spendingPace}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <IncomeVsExpenseCard data={metrics.incomeVsExpense} />
        <TopPeopleCard
          monthName={metrics.monthName}
          summaries={monthPeople}
          totalOutstanding={totalOutstanding}
        />
      </div>

      <RecentTransactionsPanel
        transactions={recentTransactions}
        todayIso={todayIso}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-36 w-full rounded-3xl" />
          <Skeleton className="h-36 w-full rounded-3xl" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-72 w-full rounded-3xl" />
            <Skeleton className="h-72 w-full rounded-3xl" />
          </div>
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      }
    >
      <DashboardOverview />
    </Suspense>
  );
}
