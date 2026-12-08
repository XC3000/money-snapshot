import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import {
  getCachedDashboardTransactions,
  getCachedShellData,
} from "@/lib/data/finance-cache";
import { IncomeVsExpenseCard } from "@/components/features/dashboard/income-vs-expense-card";
import { MonthAtAGlanceCard } from "@/components/features/dashboard/month-at-a-glance-card";
import { RecentTransactionsPanel } from "@/components/features/dashboard/recent-transactions-panel";
import { SpendVelocityCard } from "@/components/features/dashboard/spend-velocity-card";
import { SpendingByCategoryCard } from "@/components/features/dashboard/spending-by-category-card";
import { SpendingPaceCard } from "@/components/features/dashboard/spending-pace-card";
import { Panel } from "@/components/ui/fields";
import { NetWorthCard } from "@/components/ui/net-worth-card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import {
  computeDashboardMetrics,
  formatLocalDateISO,
  getSixMonthWindowStartISO,
} from "@/lib/analytics/dashboard";
import { ACCOUNT_TYPE_META } from "@/lib/format/icons";
import type { AccountType } from "@/lib/types/finance";

async function DashboardOverview() {
  const session = await requireAuthSession();
  const now = new Date();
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
  const accounts = shellData.accounts.filter((a) => !a.archived);
  let totalBalance = 0;
  const byType = new Map<string, number>();

  for (const acc of accounts) {
    const bal = Number(acc.current_balance ?? 0);
    totalBalance += bal;
    byType.set(acc.type, (byType.get(acc.type) ?? 0) + bal);
  }

  const metrics = computeDashboardMetrics(windowTransactions, categories, now);
  const recentTransactions = windowTransactions.slice(0, 8);

  const firstName =
    displayName?.split(" ")[0] || session.email?.split("@")[0] || "friend";

  const breakdown = Array.from(byType.entries()).map(([type, amount]) => ({
    label: ACCOUNT_TYPE_META[type as AccountType]?.label ?? type,
    amount,
  }));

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

      <div className="stagger grid gap-4 lg:grid-cols-3">
        <NetWorthCard
          className="lg:col-span-2"
          amount={totalBalance}
          monthlyDelta={0}
          deltaLabel="across active accounts"
          breakdown={breakdown}
        />

        <Panel title="Accounts" className="rounded-3xl">
          <div className="flex flex-1 flex-col justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="font-heading text-3xl font-semibold tabular-nums">
                {accounts.length}
              </p>
              <p className="text-sm text-muted-foreground">
                {accounts.length === 0
                  ? "Add a bank, UPI wallet, or cash account to record transactions."
                  : "Active accounts synced with SQL balances."}
              </p>
            </div>
            <Link
              href="/accounts"
              className="press inline-flex h-10 items-center justify-center rounded-xl bg-secondary px-4 text-sm font-medium text-secondary-foreground hover:bg-secondary/80"
            >
              Manage accounts
            </Link>
          </div>
        </Panel>
      </div>

      <MonthAtAGlanceCard
        monthName={metrics.monthName}
        metrics={metrics.atAGlance}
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
          <Skeleton className="h-52 w-full rounded-3xl" />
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
