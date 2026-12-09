import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import {
  getCachedDashboardTransactions,
  getCachedShellData,
} from "@/lib/data/finance-cache";
import { getRequestNow } from "@/lib/data/request-time";
import { DashboardSplitCard } from "@/components/features/dashboard/dashboard-split-card";
import { IncomeVsExpenseCard } from "@/components/features/dashboard/income-vs-expense-card";
import { MonthAtAGlanceCard } from "@/components/features/dashboard/month-at-a-glance-card";
import { RecentTransactionsPanel } from "@/components/features/dashboard/recent-transactions-panel";
import { SpendVelocityCard } from "@/components/features/dashboard/spend-velocity-card";
import { SpendingByCategoryCard } from "@/components/features/dashboard/spending-by-category-card";
import { SpendingPaceCard } from "@/components/features/dashboard/spending-pace-card";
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

  const [shellData, windowTransactions] = await Promise.all([
    getCachedShellData(session.userId, session.accessToken),
    getCachedDashboardTransactions(
      session.userId,
      session.accessToken,
      sixMonthsStartIso,
    ),
  ]);

  const { displayName, categories } = shellData;
  const metrics = computeDashboardMetrics(windowTransactions, categories, now);
  const recentTransactions = windowTransactions.slice(0, 8);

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

      <IncomeVsExpenseCard data={metrics.incomeVsExpense} />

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
