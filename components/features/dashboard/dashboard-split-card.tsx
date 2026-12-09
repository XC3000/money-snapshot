"use client";

import { useMemo } from "react";
import {
  buildSplitBarItems,
  computeBudgetSplitMonthMetrics,
  computeSplitAllowance,
  DEFAULT_SPLIT_TARGETS,
  getDaysRemainingInMonth,
} from "@/lib/analytics/budget-split";
import { parseMonthParam } from "@/lib/analytics/month";
import { formatINR } from "@/lib/format/currency";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import { useBudgetSplit } from "@/components/features/budget-split/budget-split-provider";
import { SplitBarsCard } from "@/components/features/budget-split/split-bars-card";

export function DashboardSplitCard({
  transactions,
  categories,
  todayIso,
  monthName,
}: {
  transactions: TransactionRecord[];
  categories: CategoryRecord[];
  todayIso: string;
  monthName: string;
}) {
  const { bucketOverrides, getPlan } = useBudgetSplit();
  const referenceDate = useMemo(
    () => new Date(`${todayIso}T12:00:00`),
    [todayIso],
  );
  const monthContext = useMemo(
    () => parseMonthParam(todayIso.slice(0, 7), referenceDate),
    [todayIso, referenceDate],
  );
  const plan = getPlan(monthContext.monthKey);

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

  const effectiveIncome =
    plan && plan.income > 0 ? plan.income : monthMetrics.recordedIncome;
  const targets = plan?.targets ?? DEFAULT_SPLIT_TARGETS;
  const daysRemaining = getDaysRemainingInMonth(monthContext, referenceDate);

  const allowance = useMemo(
    () =>
      computeSplitAllowance({
        income: effectiveIncome,
        fixedExpenses: plan?.fixedExpenses ?? 0,
        targets,
        needsSpent: monthMetrics.needsSpent,
        wantsSpent: monthMetrics.wantsSpent,
        savingsTaggedSpent: monthMetrics.savingsTaggedSpent,
        daysRemaining,
      }),
    [effectiveIncome, plan?.fixedExpenses, targets, monthMetrics, daysRemaining],
  );

  const bars = useMemo(
    () => buildSplitBarItems(monthMetrics, allowance),
    [monthMetrics, allowance],
  );

  const subtitle =
    plan && plan.income > 0
      ? `Based on ${formatINR(plan.income)} planned income · ${targets.needs}/${targets.wants}/${targets.savings} target`
      : monthMetrics.recordedIncome > 0
        ? `Using ${formatINR(monthMetrics.recordedIncome)} recorded DB income · Enter custom income in 50/30/20`
        : "Set your monthly income in 50/30/20 Split to compare against target rupees";

  return (
    <SplitBarsCard
      title={`${monthName} 50/30/20 split`}
      subtitle={subtitle}
      bars={bars}
      hasIncome={effectiveIncome > 0}
      ctaHref="/split"
      ctaLabel={plan && plan.income > 0 ? "Open 50/30/20" : "Plan your month"}
    />
  );
}
