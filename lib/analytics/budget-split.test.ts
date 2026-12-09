import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import type * as SplitModule from "./budget-split";
import type * as MonthModule from "./month";

const require = createRequire(import.meta.url);
const {
  buildSplitBarItems,
  computeBudgetSplitMonthMetrics,
  computeSplitAllowance,
  formatSavingsVerdict,
  getDaysRemainingInMonth,
  resolveDefaultSplitBucket,
} = require("./budget-split.ts") as typeof SplitModule;
const { parseMonthParam } = require("./month.ts") as typeof MonthModule;

const CATEGORIES: CategoryRecord[] = [
  {
    id: "cat-rent",
    name: "Rent",
    kind: "expense",
    icon: "home",
    color: "var(--chart-4)",
    is_default: true,
  },
  {
    id: "cat-groceries",
    name: "Groceries",
    kind: "expense",
    icon: "shopping-basket",
    color: "var(--chart-1)",
    is_default: true,
  },
  {
    id: "cat-dining",
    name: "Food & Dining",
    kind: "expense",
    icon: "utensils",
    color: "var(--chart-2)",
    is_default: true,
  },
  {
    id: "cat-travel",
    name: "Travel",
    kind: "expense",
    icon: "plane",
    color: "var(--chart-5)",
    is_default: true,
  },
  {
    id: "cat-sip",
    name: "SIP",
    kind: "expense",
    icon: "trending-up",
    color: "var(--chart-6)",
    is_default: false,
  },
  {
    id: "cat-petrol",
    name: "Petrol",
    kind: "expense",
    icon: "fuel",
    color: "var(--chart-3)",
    is_default: false,
  },
  {
    id: "cat-salary",
    name: "Salary",
    kind: "income",
    icon: "briefcase",
    color: "var(--chart-1)",
    is_default: true,
  },
];

function makeTx(
  partial: Partial<TransactionRecord> &
    Pick<TransactionRecord, "id" | "kind" | "amount" | "occurred_on">,
): TransactionRecord {
  return {
    account_id: "acc-1",
    category_id: null,
    title: null,
    description: null,
    transfer_account_id: null,
    created_at: "2026-12-01T10:00:00Z",
    ...partial,
  };
}

describe("resolveDefaultSplitBucket", () => {
  it("maps needs, wants, savings and falls back unmatched expenses to wants", () => {
    assert.deepEqual(
      resolveDefaultSplitBucket({ name: "Rent", kind: "expense" }),
      { bucket: "needs", fellBackToWants: false },
    );
    assert.deepEqual(
      resolveDefaultSplitBucket({ name: "Travel", kind: "expense" }),
      { bucket: "wants", fellBackToWants: false },
    );
    assert.deepEqual(
      resolveDefaultSplitBucket({ name: "SIP", kind: "expense" }),
      { bucket: "savings", fellBackToWants: false },
    );
    assert.deepEqual(
      resolveDefaultSplitBucket({ name: "Petrol", kind: "expense" }),
      { bucket: "wants", fellBackToWants: true },
    );
    assert.deepEqual(
      resolveDefaultSplitBucket({ name: "Salary", kind: "income" }),
      { bucket: null, fellBackToWants: false },
    );
  });
});

describe("computeSplitAllowance", () => {
  it("computes 50/30/20 targets, fixed expense reservation without double-counting, and safe daily spend", () => {
    // Unpaid fixed costs (30k fixed, 0 logged in Needs yet) are reserved from allowance
    const reserved = computeSplitAllowance({
      income: 100000,
      fixedExpenses: 30000,
      targets: { needs: 50, wants: 30, savings: 20 },
      needsSpent: 0,
      wantsSpent: 10000,
      daysRemaining: 10,
    });
    assert.equal(reserved.spendingAllowance, 50000);
    assert.equal(reserved.effectiveFixedSpent, 0);
    assert.equal(reserved.nonFixedSpent, 10000);
    assert.equal(reserved.spendingMoneyLeft, 40000);
    assert.equal(reserved.safeDailySpend, 4000);

    // Once Needs (42k) covers fixedExpenses (30k), fixed is not double-counted
    const result = computeSplitAllowance({
      income: 100000,
      fixedExpenses: 30000,
      targets: { needs: 50, wants: 30, savings: 20 },
      needsSpent: 42000,
      wantsSpent: 18000,
      savingsTaggedSpent: 15000,
      daysRemaining: 10,
    });

    assert.equal(result.targetNeeds, 50000);
    assert.equal(result.targetWants, 30000);
    assert.equal(result.targetSavings, 20000);
    assert.equal(result.spendingAllowance, 50000);
    assert.equal(result.effectiveFixedSpent, 30000);
    assert.equal(result.nonFixedSpent, 30000);
    assert.equal(result.spendingMoneyLeft, 20000);
    assert.equal(result.safeDailySpend, 2000);
    assert.equal(result.actualSaved, 40000);
    assert.equal(result.savingsGoalDelta, 20000);
    assert.equal(result.isInvalidTargetSum, false);
    assert.equal(result.isNegativeAllowance, false);
  });

  it("handles negative allowance when fixed expenses + savings exceed income", () => {
    const neg = computeSplitAllowance({
      income: 50000,
      fixedExpenses: 40000,
      targets: { needs: 50, wants: 30, savings: 25 },
      needsSpent: 10000,
      wantsSpent: 5000,
      daysRemaining: 8,
    });

    assert.equal(neg.spendingAllowance, -2500);
    assert.equal(neg.isNegativeAllowance, true);
    assert.equal(neg.fixedExceedsNeedsTarget, true);
    assert.equal(neg.safeDailySpend, 0);
    assert.equal(neg.usedAllowancePct, 100);
  });

  it("handles overspent Needs+Wants and target percentages not summing to 100", () => {
    const result = computeSplitAllowance({
      income: 50000,
      targets: { needs: 50, wants: 30, savings: 30 },
      needsSpent: 30000,
      wantsSpent: 15000,
      daysRemaining: 5,
    });

    assert.equal(result.targetPctSum, 110);
    assert.equal(result.isInvalidTargetSum, true);
    assert.equal(result.spendingAllowance, 35000);
    assert.equal(result.spendingMoneyLeft, -10000);
    assert.equal(result.isOverspent, true);
    assert.equal(result.safeDailySpend, 0);
  });

  it("handles the last day of the month (daysRemaining = 1) and past months (daysRemaining = 0)", () => {
    const lastDayRef = new Date(2026, 11, 31, 18, 0, 0);
    const decCtx = parseMonthParam("2026-12", lastDayRef);
    const remainingOnLastDay = getDaysRemainingInMonth(decCtx, lastDayRef);
    assert.equal(remainingOnLastDay, 1);

    const lastDayAllowance = computeSplitAllowance({
      income: 80000,
      needsSpent: 35000,
      wantsSpent: 19000,
      daysRemaining: remainingOnLastDay,
    });

    assert.equal(lastDayAllowance.spendingAllowance, 64000);
    assert.equal(lastDayAllowance.spendingMoneyLeft, 10000);
    assert.equal(lastDayAllowance.safeDailySpend, 10000);

    const novCtx = parseMonthParam("2026-11", lastDayRef);
    assert.equal(getDaysRemainingInMonth(novCtx, lastDayRef), 0);

    const pastAllowance = computeSplitAllowance({
      income: 80000,
      needsSpent: 35000,
      wantsSpent: 19000,
      daysRemaining: 0,
    });
    assert.equal(pastAllowance.safeDailySpend, 0);
  });

  it("formats savings verdict cleanly", () => {
    const fmt = (n: number) => `₹${n}`;
    assert.equal(
      formatSavingsVerdict(4200, fmt),
      "₹4200 above your savings target.",
    );
    assert.equal(
      formatSavingsVerdict(-1200, fmt),
      "₹1200 short of your savings target.",
    );
    assert.equal(formatSavingsVerdict(0, fmt), "Right on your savings target.");
  });
});

describe("computeBudgetSplitMonthMetrics & buildSplitBarItems", () => {
  it("aggregates 3 buckets, weekly stack, category overrides, and 3 split bars", () => {
    const refDay29 = new Date(2026, 11, 29, 10, 0, 0);
    const decCtx = parseMonthParam("2026-12", refDay29);

    const txs: TransactionRecord[] = [
      makeTx({ id: "inc", kind: "income", amount: 100000, occurred_on: "2026-12-01", category_id: "cat-salary" }),
      makeTx({ id: "t1", kind: "expense", amount: 30000, occurred_on: "2026-12-02", category_id: "cat-rent" }),
      makeTx({ id: "t2", kind: "expense", amount: 8000, occurred_on: "2026-12-10", category_id: "cat-dining" }),
      makeTx({ id: "t3", kind: "expense", amount: 20000, occurred_on: "2026-12-16", category_id: "cat-sip" }),
      makeTx({ id: "t4", kind: "expense", amount: 2000, occurred_on: "2026-12-29", category_id: "cat-petrol" }),
      makeTx({ id: "p1", kind: "expense", amount: 25000, occurred_on: "2026-11-05", category_id: "cat-rent" }),
    ];

    const metrics = computeBudgetSplitMonthMetrics(txs, CATEGORIES, decCtx, {
      bucketOverrides: { "cat-petrol": "needs" },
      referenceDate: refDay29,
    });

    assert.equal(metrics.recordedIncome, 100000);
    assert.equal(metrics.needsSpent, 32000);
    assert.equal(metrics.wantsSpent, 8000);
    assert.equal(metrics.savingsTaggedSpent, 20000);
    assert.equal(metrics.canReflect, true);

    const allowance = computeSplitAllowance({
      income: 100000,
      needsSpent: metrics.needsSpent,
      wantsSpent: metrics.wantsSpent,
      savingsTaggedSpent: metrics.savingsTaggedSpent,
      daysRemaining: 3,
    });
    const bars = buildSplitBarItems(metrics, allowance);

    assert.equal(bars.length, 3);
    assert.equal(bars[0].actualPctOfIncome, 32); // Needs
    assert.equal(bars[1].actualPctOfIncome, 8);  // Wants
    assert.equal(bars[2].actualPctOfIncome, 60); // Savings = 100k - 40k
    assert.equal(bars[0].isOffTarget, false);
    assert.equal(bars[2].isOffTarget, false);
    assert.equal(metrics.weeklyStack[0].needs, 30000);
    assert.equal(metrics.weeklyStack[1].wants, 8000);
    assert.equal(metrics.weeklyStack[2].savings, 20000);
    assert.equal(metrics.weeklyStack[4].needs, 2000);
  });
});
