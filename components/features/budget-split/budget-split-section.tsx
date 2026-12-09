"use client";

import { useMemo, useState } from "react";
import { Percent, PencilLine, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import {
  buildSplitBarItems,
  computeBudgetSplitMonthMetrics,
  computeSplitAllowance,
  DEFAULT_SPLIT_TARGETS,
  getDaysRemainingInMonth,
  SPLIT_BUCKET_META,
  SPLIT_BUCKET_ORDER,
} from "@/lib/analytics/budget-split";
import type { MonthContext } from "@/lib/analytics/month";
import { formatINR } from "@/lib/format/currency";
import type { SplitBucket } from "@/lib/types/budget-split";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/fields";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { TransactionListRow } from "@/components/features/transactions/transaction-list-row";
import { useBudgetSplit } from "./budget-split-provider";
import { SplitBarsCard } from "./split-bars-card";
import { SplitBucketCards } from "./split-bucket-cards";
import { SplitCatchCard } from "./split-catch-card";
import { SplitReflectionSheet } from "./split-reflection-sheet";
import { SplitWeeklyChart } from "./split-weekly-chart";

export function BudgetSplitSection({
  transactions,
  categories,
  monthContext,
  todayIso,
  mode = "month",
}: {
  transactions: TransactionRecord[];
  categories: CategoryRecord[];
  monthContext: MonthContext;
  todayIso: string;
  mode?: "catch" | "month";
}) {
  const { openQuickExpense } = useQuickAdd();
  const {
    bucketOverrides,
    getPlan,
    upsertPlan,
    copyPreviousMonthPlan,
    saveReflection,
  } = useBudgetSplit();

  const [selectedBucket, setSelectedBucket] = useState<SplitBucket | null>(null);
  const [isReflectionOpen, setIsReflectionOpen] = useState(false);

  const plan = getPlan(monthContext.monthKey);
  const prevPlan = getPlan(monthContext.prevMonthKey);

  const referenceDate = useMemo(
    () => new Date(`${todayIso}T12:00:00`),
    [todayIso],
  );

  const monthMetrics = useMemo(
    () =>
      computeBudgetSplitMonthMetrics(transactions, categories, monthContext, {
        bucketOverrides,
        referenceDate,
        hasReflection: Boolean(plan?.reflectionCompletedAt),
      }),
    [
      transactions,
      categories,
      monthContext,
      bucketOverrides,
      referenceDate,
      plan?.reflectionCompletedAt,
    ],
  );

  const daysRemaining = useMemo(
    () => getDaysRemainingInMonth(monthContext, referenceDate),
    [monthContext, referenceDate],
  );

  const effectiveIncome = plan?.income ?? 0;
  const fixedExpenses = plan?.fixedExpenses ?? 0;
  const targets = plan?.targets ?? DEFAULT_SPLIT_TARGETS;

  const allowance = useMemo(
    () =>
      computeSplitAllowance({
        income: effectiveIncome,
        fixedExpenses,
        targets,
        needsSpent: monthMetrics.needsSpent,
        wantsSpent: monthMetrics.wantsSpent,
        savingsTaggedSpent: monthMetrics.savingsTaggedSpent,
        daysRemaining,
      }),
    [effectiveIncome, fixedExpenses, targets, monthMetrics, daysRemaining],
  );

  const bars = useMemo(
    () => buildSplitBarItems(monthMetrics, allowance),
    [monthMetrics, allowance],
  );

  const monthExpenses = useMemo(
    () =>
      transactions
        .filter(
          (tx) =>
            tx.kind === "expense" &&
            tx.occurred_on.slice(0, 7) === monthContext.monthKey,
        )
        .sort(
          (a, b) =>
            b.occurred_on.localeCompare(a.occurred_on) ||
            b.created_at.localeCompare(a.created_at),
        ),
    [transactions, monthContext.monthKey],
  );

  const filteredExpenses = useMemo(() => {
    if (!selectedBucket) return monthExpenses;
    return monthExpenses.filter(
      (tx) => monthMetrics.bucketByTxId[tx.id] === selectedBucket,
    );
  }, [monthExpenses, selectedBucket, monthMetrics.bucketByTxId]);

  function handleCopyLastMonth() {
    const ok = copyPreviousMonthPlan(
      monthContext.monthKey,
      monthContext.prevMonthKey,
    );
    if (ok) {
      toast.success(
        `Copied ${monthContext.prevMonthShort} plan into ${monthContext.monthShort}`,
      );
    }
  }

  const showExpensePanel = mode === "catch" || selectedBucket !== null;

  return (
    <section
      aria-label="50/30/20 budget split"
      className="flex w-full min-w-0 flex-col gap-5"
    >
      <SplitCatchCard
        monthKey={monthContext.monthKey}
        monthName={monthContext.monthName}
        plan={plan}
        hasPrevPlan={Boolean(prevPlan)}
        recordedIncome={monthMetrics.recordedIncome}
        needsSpent={monthMetrics.needsSpent}
        wantsSpent={monthMetrics.wantsSpent}
        savingsTaggedSpent={monthMetrics.savingsTaggedSpent}
        daysRemaining={daysRemaining}
        mode={mode}
        onChangePlan={(patch) => upsertPlan(monthContext.monthKey, patch)}
        onCopyLastMonth={handleCopyLastMonth}
      />

      <SplitBarsCard
        title={`${monthContext.monthName} 50/30/20 split`}
        subtitle="Three bars comparing your actual DB split against your target percentages. Tap a bar to filter expenses."
        bars={bars}
        hasIncome={effectiveIncome > 0}
        selectedBucket={selectedBucket}
        onSelectBucket={setSelectedBucket}
      />

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-base font-semibold text-foreground">
              Needs · Wants · Savings
            </h2>
            <p className="text-xs text-muted-foreground">
              Tap a card to filter {monthContext.monthName} DB transactions
            </p>
          </div>
          {selectedBucket ? (
            <button
              type="button"
              onClick={() => setSelectedBucket(null)}
              className="press inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <X className="size-3" aria-hidden="true" />
              Clear {SPLIT_BUCKET_META[selectedBucket].label} filter
            </button>
          ) : null}
        </div>

        <SplitBucketCards
          bars={bars}
          hasIncome={effectiveIncome > 0}
          selectedBucket={selectedBucket}
          prevMonthShort={monthContext.prevMonthShort}
          onSelectBucket={setSelectedBucket}
        />
      </div>

      {showExpensePanel ? (
        <Panel
          title={
            selectedBucket
              ? `${SPLIT_BUCKET_META[selectedBucket].label} transactions`
              : `${monthContext.monthName} DB expenses`
          }
          className="rounded-3xl"
          action={
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip
                selected={selectedBucket === null}
                onClick={() => setSelectedBucket(null)}
              >
                All ({monthExpenses.length})
              </Chip>
              {SPLIT_BUCKET_ORDER.map((bucket) => {
                const count = monthMetrics.txCountByBucket[bucket];
                return (
                  <Chip
                    key={bucket}
                    selected={selectedBucket === bucket}
                    onClick={() =>
                      setSelectedBucket(
                        selectedBucket === bucket ? null : bucket,
                      )
                    }
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ background: SPLIT_BUCKET_META[bucket].cssVar }}
                      aria-hidden="true"
                    />
                    {SPLIT_BUCKET_META[bucket].label} ({count})
                  </Chip>
                );
              })}
            </div>
          }
        >
          {filteredExpenses.length === 0 ? (
            <EmptyState
              icon={<Percent className="size-5" aria-hidden="true" />}
              title={
                selectedBucket
                  ? `No ${SPLIT_BUCKET_META[selectedBucket].label.toLowerCase()} expenses`
                  : `No ${monthContext.monthName} expenses yet`
              }
              message={
                selectedBucket
                  ? selectedBucket === "savings"
                    ? `No expenses tagged as Savings in ${monthContext.monthName}. You can tag SIP/investment categories as Savings in Profile.`
                    : `No transactions mapped to ${SPLIT_BUCKET_META[selectedBucket].label} in ${monthContext.monthName}.`
                  : "Record an expense and it will carry over automatically into Needs, Wants, or Savings."
              }
              ctaLabel={
                selectedBucket ? "Show all expenses" : "Quick add expense"
              }
              onAction={() => {
                if (selectedBucket) {
                  setSelectedBucket(null);
                } else {
                  openQuickExpense();
                }
              }}
              className="py-8"
            />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {filteredExpenses.slice(0, 25).map((tx) => (
                <TransactionListRow key={tx.id} tx={tx} showDate />
              ))}
              {filteredExpenses.length > 25 ? (
                <li className="pt-3 text-center text-xs text-muted-foreground">
                  Showing 25 of {filteredExpenses.length} expenses
                </li>
              ) : null}
            </ul>
          )}
        </Panel>
      ) : null}

      <SplitWeeklyChart
        data={monthMetrics.weeklyStack}
        monthShort={monthContext.monthShort}
      />

      {/* Month-End Check-in / Reflection */}
      {plan?.reflectionCompletedAt ? (
        <Card className="rounded-3xl border-[var(--gold)]/35 bg-[var(--gold)]/8">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles
                  className="size-4 text-[var(--gold)]"
                  aria-hidden="true"
                />
                {monthContext.monthName} check-in
              </CardTitle>
              <CardDescription>
                Income:{" "}
                {formatINR(
                  plan.income > 0 ? plan.income : monthMetrics.recordedIncome,
                )}{" "}
                · Spent (Needs + Wants):{" "}
                {formatINR(allowance.spentOnNeedsAndWants)}
              </CardDescription>
            </div>
            <CardAction>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsReflectionOpen(true)}
                className="press"
              >
                <PencilLine className="size-3.5" aria-hidden="true" />
                Edit check-in
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/80 bg-card/80 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                What worked well
              </p>
              <p className="mt-1 text-sm leading-relaxed text-foreground">
                {plan.reflectionWentWell || "No notes recorded."}
              </p>
            </div>
            <div className="rounded-2xl border border-border/80 bg-card/80 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Next month adjustment
              </p>
              <p className="mt-1 text-sm leading-relaxed text-foreground">
                {plan.reflectionImprove || "No adjustment notes recorded."}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : monthMetrics.canReflect ? (
        <Card className="rounded-3xl border-[var(--gold)]/40 bg-[var(--gold)]/10">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles
                  className="size-4 text-[var(--gold)]"
                  aria-hidden="true"
                />
                Month-end 50/30/20 check-in ready
              </CardTitle>
              <CardDescription>
                {monthMetrics.isPastMonth
                  ? `Review how ${monthContext.monthTitle} stacked up against your Needs / Wants / Savings targets.`
                  : `You're in the final days of ${monthContext.monthName}. Review your split and capture what to adjust next month.`}
              </CardDescription>
            </div>
            <CardAction>
              <Button
                type="button"
                variant="gold"
                size="sm"
                onClick={() => setIsReflectionOpen(true)}
                className="press"
              >
                Open check-in
              </Button>
            </CardAction>
          </CardHeader>
        </Card>
      ) : null}

      <SplitReflectionSheet
        open={isReflectionOpen}
        onOpenChange={setIsReflectionOpen}
        monthTitle={monthContext.monthTitle}
        plan={plan}
        recordedIncome={monthMetrics.recordedIncome}
        needsSpent={monthMetrics.needsSpent}
        wantsSpent={monthMetrics.wantsSpent}
        savingsTaggedSpent={monthMetrics.savingsTaggedSpent}
        bars={bars}
        onSave={(payload) =>
          saveReflection(monthContext.monthKey, payload, {
            income:
              plan?.income && plan.income > 0
                ? plan.income
                : monthMetrics.recordedIncome,
            fixedExpenses: plan?.fixedExpenses ?? 0,
            targets: plan?.targets ?? DEFAULT_SPLIT_TARGETS,
          })
        }
      />
    </section>
  );
}
