import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import type * as MonthModule from "./month";

const require = createRequire(import.meta.url);
const { computeMonthViewMetrics, parseMonthParam } = require(
  "./month.ts",
) as typeof MonthModule;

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

describe("parseMonthParam", () => {
  const ref = new Date(2026, 11, 9, 10, 0, 0); // 9 Dec 2026

  it("computes December 2026 with Tuesday start (offset 1) and current-month defaults", () => {
    const ctx = parseMonthParam("2026-12", ref);
    assert.equal(ctx.monthTitle, "December 2026");
    assert.equal(ctx.firstWeekdayOffset, 1); // Mon blank, 1st on Tue
    assert.equal(ctx.daysInMonth, 31);
    assert.equal(ctx.isCurrentMonth, true);
    assert.equal(ctx.defaultSelectedDay, 9);
    assert.equal(ctx.prevMonthStartISO, "2026-11-01");
    assert.equal(ctx.prevMonthKey, "2026-11");
    assert.equal(ctx.nextMonthKey, "2027-01");
  });

  it("handles leap-year February and falls back on invalid month params", () => {
    const febLeap = parseMonthParam("2024-02", ref);
    assert.equal(febLeap.daysInMonth, 29);
    assert.equal(febLeap.isCurrentMonth, false);
    assert.equal(febLeap.defaultSelectedDay, 1);

    const invalid = parseMonthParam("2026-13", ref);
    assert.equal(invalid.monthKey, "2026-12");
  });
});

describe("computeMonthViewMetrics", () => {
  const ref = new Date(2026, 11, 9, 10, 0, 0);
  const ctx = parseMonthParam("2026-12", ref);

  it("computes expense-only heatmap tiers while keeping income/transfers in day drill-down", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "1", kind: "income", amount: 92000, occurred_on: "2026-12-01", category_id: "cat-salary" }),
      makeTx({ id: "2", kind: "expense", amount: 28000, occurred_on: "2026-12-05", category_id: "cat-rent" }),
      makeTx({ id: "3", kind: "expense", amount: 4000, occurred_on: "2026-12-08", category_id: "cat-groceries", title: "Zepto" }),
      makeTx({ id: "4", kind: "transfer", amount: 10000, occurred_on: "2026-12-01", transfer_account_id: "acc-2" }),
    ];

    const metrics = computeMonthViewMetrics(txs, CATEGORIES, ctx);

    assert.equal(metrics.summary.income, 92000);
    assert.equal(metrics.summary.spent, 32000);
    assert.equal(metrics.summary.saved, 60000);

    const day1 = metrics.dailyCells[0];
    const day5 = metrics.dailyCells[4];
    const day8 = metrics.dailyCells[7];

    assert.equal(day1.spent, 0);
    assert.equal(day1.income, 92000);
    assert.equal(day1.intensityTier, 0);
    assert.equal(metrics.transactionsByDay[1].length, 2);

    assert.equal(day5.intensityTier, 4);
    assert.equal(day8.intensityTier, 1);
  });

  it("calculates Where it went share % and MoM delta vs previous month", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "1", kind: "expense", amount: 28000, occurred_on: "2026-12-05", category_id: "cat-rent" }),
      makeTx({ id: "2", kind: "expense", amount: 4600, occurred_on: "2026-12-08", category_id: "cat-groceries", title: "Zepto" }),
      // Previous month: Rent same, Groceries 10000 -> -54%
      makeTx({ id: "3", kind: "expense", amount: 28000, occurred_on: "2026-11-05", category_id: "cat-rent" }),
      makeTx({ id: "4", kind: "expense", amount: 10000, occurred_on: "2026-11-12", category_id: "cat-groceries" }),
    ];

    const metrics = computeMonthViewMetrics(txs, CATEGORIES, ctx);
    assert.equal(metrics.whereItWent[0]?.name, "Rent");
    assert.equal(metrics.whereItWent[0]?.momDeltaPct, 0);
    assert.equal(metrics.whereItWent[1]?.name, "Groceries");
    assert.equal(metrics.whereItWent[1]?.momDeltaPct, -54);
  });

  it("extracts topExpenses and frequentNotes grouped by title regardless of description", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "1", kind: "expense", amount: 500, occurred_on: "2026-12-02", category_id: "cat-groceries", title: "Zepto", description: "Milk and bread" }),
      makeTx({ id: "2", kind: "expense", amount: 1200, occurred_on: "2026-12-06", category_id: "cat-groceries", title: "zepto ", description: "Weekly veggies" }),
      makeTx({ id: "3", kind: "expense", amount: 3000, occurred_on: "2026-12-07", category_id: "cat-rent", title: "Maintenance" }),
    ];

    const metrics = computeMonthViewMetrics(txs, CATEGORIES, ctx);
    assert.equal(metrics.topExpenses[0]?.id, "3");
    assert.equal(metrics.frequentNotes.length, 1);
    assert.equal(metrics.frequentNotes[0]?.count, 2);
    assert.equal(metrics.frequentNotes[0]?.totalAmount, 1700);
  });
});
