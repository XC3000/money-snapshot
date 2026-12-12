import { getSpendAmount } from "./spend.ts";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import type {
  BudgetSplitMonthMetrics,
  SplitAllowanceMetrics,
  SplitBarItem,
  SplitBucket,
  SplitBucketMeta,
  SplitTargets,
  WeeklySplitPoint,
} from "@/lib/types/budget-split";
import type { MonthContext } from "./month";

export const SPLIT_BUCKET_ORDER: readonly SplitBucket[] = [
  "needs",
  "wants",
  "savings",
] as const;

export const DEFAULT_SPLIT_TARGETS: SplitTargets = {
  needs: 50,
  wants: 30,
  savings: 20,
};

export const SPLIT_BUCKET_META: Record<SplitBucket, SplitBucketMeta> = {
  needs: {
    bucket: "needs",
    label: "Needs",
    defaultPct: 50,
    description: "Rent, groceries, bills, transport, EMIs & insurance",
    cssVar: "var(--split-needs)",
  },
  wants: {
    bucket: "wants",
    label: "Wants",
    defaultPct: 30,
    description: "Dining out, shopping, trips, subscriptions & lifestyle",
    cssVar: "var(--split-wants)",
  },
  savings: {
    bucket: "savings",
    label: "Savings",
    defaultPct: 20,
    description: "SIPs, investments, emergency fund & extra loan repayments",
    cssVar: "var(--split-savings)",
  },
};

const NEEDS_NAMES = new Set([
  "groceries",
  "rent",
  "transport",
  "bills & utilities",
  "health",
  "household",
  "education",
  "insurance",
  "emi",
  "emis",
]);

const WANTS_NAMES = new Set([
  "food & dining",
  "shopping",
  "entertainment",
  "social life",
  "beauty",
  "apparel",
  "travel",
  "subscriptions",
  "other",
]);

const SAVINGS_NAMES = new Set([
  "savings",
  "investments",
  "sip",
  "sips",
  "mutual funds",
  "emergency fund",
]);

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Resolves the default 50/30/20 bucket for a category by name.
 * Income categories return `null`. Unmatched expense categories fall back to `'wants'`.
 */
export function resolveDefaultSplitBucket(
  category: Pick<CategoryRecord, "name" | "kind">,
): { bucket: SplitBucket | null; fellBackToWants: boolean } {
  if (category.kind === "income") {
    return { bucket: null, fellBackToWants: false };
  }

  const normalized = category.name.trim().toLowerCase();
  if (NEEDS_NAMES.has(normalized)) {
    return { bucket: "needs", fellBackToWants: false };
  }
  if (SAVINGS_NAMES.has(normalized)) {
    return { bucket: "savings", fellBackToWants: false };
  }
  if (WANTS_NAMES.has(normalized)) {
    return { bucket: "wants", fellBackToWants: false };
  }
  return { bucket: "wants", fellBackToWants: true };
}

/**
 * Resolves the effective 50/30/20 bucket for an expense category, honoring in-memory overrides.
 */
export function getCategorySplitBucket(
  category: Pick<CategoryRecord, "id" | "name" | "kind"> | undefined,
  overrides: Record<string, SplitBucket> = {},
): SplitBucket {
  if (!category || category.kind === "income") return "wants";
  return (
    overrides[category.id] ??
    resolveDefaultSplitBucket(category).bucket ??
    "wants"
  );
}

/**
 * Returns the week-of-month index (1..5) for a 1-based day of month.
 */
export function getMonthWeekIndex(day: number): 1 | 2 | 3 | 4 | 5 {
  if (day <= 7) return 1;
  if (day <= 14) return 2;
  if (day <= 21) return 3;
  if (day <= 28) return 4;
  return 5;
}

/**
 * Computes remaining days in the month (inclusive of today when in the current month).
 * Returns 1 on the last day of the month, 0 for past months, and daysInMonth for future months.
 */
export function getDaysRemainingInMonth(
  context: Pick<
    MonthContext,
    "year" | "monthIndex" | "daysInMonth" | "isCurrentMonth"
  >,
  referenceDate: Date = new Date(),
): number {
  if (context.isCurrentMonth) {
    return Math.max(1, context.daysInMonth - referenceDate.getDate() + 1);
  }
  const refMonthStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    1,
  );
  const ctxMonthStart = new Date(context.year, context.monthIndex, 1);
  if (ctxMonthStart.getTime() < refMonthStart.getTime()) {
    return 0;
  }
  return context.daysInMonth;
}

/**
 * Computes 50/30/20 targets, "save first, spend what's left" allowance after
 * fixed expenses, remaining spending money, and safe daily spend.
 *
 * `effectiveFixedSpent = min(fixedExpenses, needsSpent)` avoids double-counting
 * fixed bills (like rent or EMIs) that have already been logged under Needs in DB.
 */
export function computeSplitAllowance({
  income,
  fixedExpenses = 0,
  targets = DEFAULT_SPLIT_TARGETS,
  needsSpent,
  wantsSpent,
  savingsTaggedSpent = 0,
  daysRemaining,
}: {
  income: number;
  fixedExpenses?: number;
  targets?: SplitTargets;
  needsSpent: number;
  wantsSpent: number;
  savingsTaggedSpent?: number;
  daysRemaining: number;
}): SplitAllowanceMetrics {
  const safeIncome = Number.isFinite(income) ? Math.max(0, income) : 0;
  const safeFixed = Number.isFinite(fixedExpenses)
    ? Math.max(0, fixedExpenses)
    : 0;
  const safeNeedsPct = Number.isFinite(targets.needs)
    ? Math.max(0, targets.needs)
    : DEFAULT_SPLIT_TARGETS.needs;
  const safeWantsPct = Number.isFinite(targets.wants)
    ? Math.max(0, targets.wants)
    : DEFAULT_SPLIT_TARGETS.wants;
  const safeSavingsPct = Number.isFinite(targets.savings)
    ? Math.max(0, targets.savings)
    : DEFAULT_SPLIT_TARGETS.savings;

  const targetPctSum = Math.round(safeNeedsPct + safeWantsPct + safeSavingsPct);
  const isInvalidTargetSum = targetPctSum !== 100;

  const safeNeedsSpent = Number.isFinite(needsSpent) ? Math.max(0, needsSpent) : 0;
  const safeWantsSpent = Number.isFinite(wantsSpent) ? Math.max(0, wantsSpent) : 0;
  const safeSavingsTagged = Number.isFinite(savingsTaggedSpent)
    ? Math.max(0, savingsTaggedSpent)
    : 0;
  const safeDaysRemaining = Math.max(0, Math.floor(daysRemaining));

  const targetNeeds = roundCurrency(safeIncome * (safeNeedsPct / 100));
  const targetWants = roundCurrency(safeIncome * (safeWantsPct / 100));
  const targetSavings = roundCurrency(safeIncome * (safeSavingsPct / 100));

  // Save first & reserve fixed costs: remaining flexible allowance for variable spending.
  const spendingAllowance = roundCurrency(
    safeIncome - safeFixed - targetSavings,
  );
  const spentOnNeedsAndWants = roundCurrency(safeNeedsSpent + safeWantsSpent);
  const totalExpenses = roundCurrency(spentOnNeedsAndWants + safeSavingsTagged);
  const effectiveFixedSpent = roundCurrency(
    Math.min(safeFixed, safeNeedsSpent),
  );
  const nonFixedSpent = roundCurrency(
    Math.max(0, spentOnNeedsAndWants - effectiveFixedSpent),
  );
  const spendingMoneyLeft = roundCurrency(spendingAllowance - nonFixedSpent);
  const isNegativeAllowance = spendingAllowance < 0;
  const fixedExceedsNeedsTarget = safeIncome > 0 && safeFixed > targetNeeds;
  const isOverspent = spendingMoneyLeft < 0;

  const safeDailySpend =
    safeDaysRemaining > 0 && spendingMoneyLeft > 0
      ? roundCurrency(spendingMoneyLeft / safeDaysRemaining)
      : 0;

  const usedAllowancePct =
    spendingAllowance <= 0
      ? nonFixedSpent > 0 || isNegativeAllowance
        ? 100
        : 0
      : Math.min(
          100,
          Math.max(0, Math.round((nonFixedSpent / spendingAllowance) * 100)),
        );

  const actualSaved = roundCurrency(safeIncome - spentOnNeedsAndWants);
  const savingsGoalDelta = roundCurrency(actualSaved - targetSavings);

  return {
    income: roundCurrency(safeIncome),
    fixedExpenses: roundCurrency(safeFixed),
    targets: {
      needs: safeNeedsPct,
      wants: safeWantsPct,
      savings: safeSavingsPct,
    },
    targetPctSum,
    isInvalidTargetSum,
    targetNeeds,
    targetWants,
    targetSavings,
    spendingAllowance,
    needsSpent: roundCurrency(safeNeedsSpent),
    wantsSpent: roundCurrency(safeWantsSpent),
    savingsTaggedSpent: roundCurrency(safeSavingsTagged),
    totalExpenses,
    spentOnNeedsAndWants,
    effectiveFixedSpent,
    nonFixedSpent,
    spendingMoneyLeft,
    daysRemaining: safeDaysRemaining,
    safeDailySpend,
    isNegativeAllowance,
    fixedExceedsNeedsTarget,
    isOverspent,
    usedAllowancePct,
    actualSaved,
    savingsGoalDelta,
  };
}

/**
 * Formats a plain-language savings verdict comparing actual savings vs target.
 */
export function formatSavingsVerdict(
  savingsGoalDelta: number,
  formatAmount: (n: number) => string,
): string {
  if (Math.abs(savingsGoalDelta) < 0.01) {
    return "Right on your savings target.";
  }
  if (savingsGoalDelta > 0) {
    return `${formatAmount(savingsGoalDelta)} above your savings target.`;
  }
  return `${formatAmount(Math.abs(savingsGoalDelta))} short of your savings target.`;
}

/**
 * Aggregates DB transactions & categories into the 3 50/30/20 buckets,
 * weekly 1..5 stacked bar series, and reflection eligibility state.
 */
export function computeBudgetSplitMonthMetrics(
  transactions: TransactionRecord[],
  categories: CategoryRecord[],
  context: MonthContext,
  options?: {
    bucketOverrides?: Record<string, SplitBucket>;
    referenceDate?: Date;
    hasReflection?: boolean;
  },
): BudgetSplitMonthMetrics {
  const overrides = options?.bucketOverrides ?? {};
  const referenceDate = options?.referenceDate ?? new Date();
  const hasReflection = options?.hasReflection ?? false;

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const currentTotals: Record<SplitBucket, number> = {
    needs: 0,
    wants: 0,
    savings: 0,
  };
  const prevTotals: Record<SplitBucket, number> = {
    needs: 0,
    wants: 0,
    savings: 0,
  };
  const txCounts: Record<SplitBucket, number> = {
    needs: 0,
    wants: 0,
    savings: 0,
  };

  const weekRanges: Record<1 | 2 | 3 | 4 | 5, string> = {
    1: "1–7",
    2: "8–14",
    3: "15–21",
    4: "22–28",
    5: context.daysInMonth > 29 ? `29–${context.daysInMonth}` : "29",
  };

  const weeklyBuckets: Record<1 | 2 | 3 | 4 | 5, Record<SplitBucket, number>> = {
    1: { needs: 0, wants: 0, savings: 0 },
    2: { needs: 0, wants: 0, savings: 0 },
    3: { needs: 0, wants: 0, savings: 0 },
    4: { needs: 0, wants: 0, savings: 0 },
    5: { needs: 0, wants: 0, savings: 0 },
  };

  const bucketByTxId: Record<string, SplitBucket> = {};
  let totalExpenses = 0;
  let prevTotalExpenses = 0;
  let recordedIncome = 0;

  for (const tx of transactions) {
    const rawAmount = Number(tx.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) continue;
    // Your spend: amount minus shares others have settled (see ./spend.ts).
    const amount = getSpendAmount(tx);

    const txMonthKey = tx.occurred_on.slice(0, 7);
    if (txMonthKey === context.monthKey) {
      if (tx.kind === "income") {
        recordedIncome = roundCurrency(recordedIncome + amount);
        continue;
      }
      if (tx.kind !== "expense") continue;

      const cat = tx.category_id ? categoryMap.get(tx.category_id) : undefined;
      const bucket = getCategorySplitBucket(cat, overrides);
      bucketByTxId[tx.id] = bucket;

      totalExpenses = roundCurrency(totalExpenses + amount);
      currentTotals[bucket] = roundCurrency(currentTotals[bucket] + amount);
      txCounts[bucket] += 1;

      const day = Number.parseInt(tx.occurred_on.slice(8, 10), 10);
      if (day >= 1 && day <= context.daysInMonth) {
        const weekIdx = getMonthWeekIndex(day);
        weeklyBuckets[weekIdx][bucket] = roundCurrency(
          weeklyBuckets[weekIdx][bucket] + amount,
        );
      }
    } else if (txMonthKey === context.prevMonthKey && tx.kind === "expense") {
      const cat = tx.category_id ? categoryMap.get(tx.category_id) : undefined;
      const bucket = getCategorySplitBucket(cat, overrides);
      prevTotalExpenses = roundCurrency(prevTotalExpenses + amount);
      prevTotals[bucket] = roundCurrency(prevTotals[bucket] + amount);
    }
  }

  const weeklyStack: WeeklySplitPoint[] = ([1, 2, 3, 4, 5] as const).map(
    (weekIndex) => {
      const w = weeklyBuckets[weekIndex];
      return {
        weekIndex,
        weekLabel: `W${weekIndex}`,
        dayRangeLabel: `${context.monthShort} ${weekRanges[weekIndex]}`,
        needs: w.needs,
        wants: w.wants,
        savings: w.savings,
        total: roundCurrency(w.needs + w.wants + w.savings),
      };
    },
  );

  const refMonthStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    1,
  );
  const ctxMonthStart = new Date(context.year, context.monthIndex, 1);
  const isPastMonth = ctxMonthStart.getTime() < refMonthStart.getTime();
  const isLastThreeDays =
    context.isCurrentMonth &&
    referenceDate.getDate() >= context.daysInMonth - 2;
  const canReflect = isLastThreeDays || (isPastMonth && !hasReflection);

  return {
    totalExpenses,
    prevTotalExpenses,
    recordedIncome,
    needsSpent: currentTotals.needs,
    wantsSpent: currentTotals.wants,
    savingsTaggedSpent: currentTotals.savings,
    prevBucketTotals: prevTotals,
    txCountByBucket: txCounts,
    weeklyStack,
    bucketByTxId,
    canReflect,
    isLastThreeDays,
    isPastMonth,
  };
}

/**
 * Builds the 3 target-vs-actual bar items for Needs, Wants, and Savings.
 */
export function buildSplitBarItems(
  monthMetrics: BudgetSplitMonthMetrics,
  allowance: SplitAllowanceMetrics,
): SplitBarItem[] {
  const spendBase = Math.max(0, monthMetrics.totalExpenses);

  return SPLIT_BUCKET_ORDER.map((bucket) => {
    const meta = SPLIT_BUCKET_META[bucket];
    const targetPct = allowance.targets[bucket];
    const targetAmount =
      bucket === "needs"
        ? allowance.targetNeeds
        : bucket === "wants"
          ? allowance.targetWants
          : allowance.targetSavings;

    const actualAmount =
      bucket === "needs"
        ? allowance.needsSpent
        : bucket === "wants"
          ? allowance.wantsSpent
          : allowance.income > 0
            ? allowance.actualSaved
            : allowance.savingsTaggedSpent;

    const prevAmount = monthMetrics.prevBucketTotals[bucket];
    const momDeltaPct =
      prevAmount > 0 && bucket !== "savings"
        ? Math.round(((actualAmount - prevAmount) / prevAmount) * 100)
        : null;

    const actualPctOfIncome =
      allowance.income > 0
        ? Math.round((actualAmount / allowance.income) * 100)
        : null;

    const shareOfSpendPct =
      spendBase > 0
        ? Math.round(
            ((bucket === "needs"
              ? allowance.needsSpent
              : bucket === "wants"
                ? allowance.wantsSpent
                : allowance.savingsTaggedSpent) /
              spendBase) *
              100,
          )
        : 0;

    const deltaFromTarget = roundCurrency(actualAmount - targetAmount);
    const isOffTarget =
      allowance.income > 0 &&
      (bucket === "savings"
        ? actualAmount < targetAmount
        : actualAmount > targetAmount);

    return {
      bucket,
      label: meta.label,
      description: meta.description,
      cssVar: meta.cssVar,
      targetPct,
      targetAmount,
      actualAmount,
      actualPctOfIncome,
      shareOfSpendPct,
      prevAmount,
      momDeltaPct,
      transactionCount: monthMetrics.txCountByBucket[bucket],
      isOffTarget,
      deltaFromTarget,
    };
  });
}
