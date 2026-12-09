export type SplitBucket = "needs" | "wants" | "savings";

export interface SplitTargets {
  needs: number;
  wants: number;
  savings: number;
}

export interface MonthlySplitPlan {
  monthKey: string;
  income: number;
  fixedExpenses: number;
  targets: SplitTargets;
  reflectionWentWell: string;
  reflectionImprove: string;
  reflectionCompletedAt: string | null;
}

export interface SplitBucketMeta {
  bucket: SplitBucket;
  label: string;
  defaultPct: number;
  description: string;
  cssVar: string;
}

export interface SplitBarItem {
  bucket: SplitBucket;
  label: string;
  description: string;
  cssVar: string;
  targetPct: number;
  targetAmount: number;
  actualAmount: number;
  actualPctOfIncome: number | null;
  shareOfSpendPct: number;
  prevAmount: number;
  momDeltaPct: number | null;
  transactionCount: number;
  isOffTarget: boolean;
  deltaFromTarget: number;
}

export interface WeeklySplitPoint {
  weekIndex: 1 | 2 | 3 | 4 | 5;
  weekLabel: string;
  dayRangeLabel: string;
  needs: number;
  wants: number;
  savings: number;
  total: number;
}

export interface SplitAllowanceMetrics {
  income: number;
  fixedExpenses: number;
  targets: SplitTargets;
  targetPctSum: number;
  isInvalidTargetSum: boolean;
  targetNeeds: number;
  targetWants: number;
  targetSavings: number;
  spendingAllowance: number;
  needsSpent: number;
  wantsSpent: number;
  savingsTaggedSpent: number;
  totalExpenses: number;
  spentOnNeedsAndWants: number;
  effectiveFixedSpent: number;
  nonFixedSpent: number;
  spendingMoneyLeft: number;
  daysRemaining: number;
  safeDailySpend: number;
  isNegativeAllowance: boolean;
  fixedExceedsNeedsTarget: boolean;
  isOverspent: boolean;
  usedAllowancePct: number;
  actualSaved: number;
  savingsGoalDelta: number;
}

export interface BudgetSplitMonthMetrics {
  totalExpenses: number;
  prevTotalExpenses: number;
  recordedIncome: number;
  needsSpent: number;
  wantsSpent: number;
  savingsTaggedSpent: number;
  prevBucketTotals: Record<SplitBucket, number>;
  txCountByBucket: Record<SplitBucket, number>;
  weeklyStack: WeeklySplitPoint[];
  bucketByTxId: Record<string, SplitBucket>;
  canReflect: boolean;
  isLastThreeDays: boolean;
  isPastMonth: boolean;
}
