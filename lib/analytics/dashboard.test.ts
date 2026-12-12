import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import type * as DashboardModule from "./dashboard";

const require = createRequire(import.meta.url);
const { computeDashboardMetrics, getSixMonthWindowStartISO } = require(
  "./dashboard.ts",
) as typeof DashboardModule;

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
    id: "cat-food",
    name: "Food & Dining",
    kind: "expense",
    icon: "utensils",
    color: "var(--chart-3)",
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
  partial: Partial<TransactionRecord> & Pick<TransactionRecord, "id" | "kind" | "amount" | "occurred_on">,
): TransactionRecord {
  return {
    account_id: "acc-1",
    category_id: null,
    title: null,
    description: null,
    transfer_account_id: null,
    created_at: "2026-12-01T00:00:00Z",
    ...partial,
  };
}

describe("computeDashboardMetrics", () => {
  const refDate = new Date(2026, 11, 9, 10, 0, 0); // 9 Dec 2026

  it("computes 6-month window start ISO cleanly", () => {
    assert.equal(getSixMonthWindowStartISO(refDate), "2026-07-01");
  });

  it("aggregates month at a glance, excludes transfers, and computes savings rate", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "1", kind: "income", amount: 90000, occurred_on: "2026-12-01", category_id: "cat-salary" }),
      makeTx({ id: "2", kind: "expense", amount: 25000, occurred_on: "2026-12-02", category_id: "cat-rent" }),
      makeTx({ id: "3", kind: "expense", amount: 2000, occurred_on: "2026-12-09", category_id: "cat-food" }),
      makeTx({ id: "4", kind: "transfer", amount: 15000, occurred_on: "2026-12-05", transfer_account_id: "acc-2" }),
    ];

    const metrics = computeDashboardMetrics(txs, CATEGORIES, refDate);

    assert.equal(metrics.monthName, "December");
    assert.equal(metrics.atAGlance.income, 90000);
    assert.equal(metrics.atAGlance.spent, 27000);
    assert.equal(metrics.atAGlance.saved, 63000);
    assert.equal(metrics.atAGlance.savingsRate, 70);
  });

  it("computes spend velocity, same-day previous month pace, and projected spend", () => {
    const txs: TransactionRecord[] = [
      // December (through day 9): 27,000 -> daily avg 3,000 -> projected 93,000
      makeTx({ id: "1", kind: "expense", amount: 18000, occurred_on: "2026-12-01", category_id: "cat-rent" }),
      makeTx({ id: "2", kind: "expense", amount: 6000, occurred_on: "2026-12-05", category_id: "cat-food" }),
      makeTx({ id: "3", kind: "expense", amount: 3000, occurred_on: "2026-12-09", category_id: "cat-food" }),
      // November (days 1-9 = 20,000; rest of Nov = 15,000; total = 35,000)
      makeTx({ id: "4", kind: "expense", amount: 18000, occurred_on: "2026-11-01", category_id: "cat-rent" }),
      makeTx({ id: "5", kind: "expense", amount: 2000, occurred_on: "2026-11-08", category_id: "cat-food" }),
      makeTx({ id: "6", kind: "expense", amount: 15000, occurred_on: "2026-11-20", category_id: "cat-food" }),
    ];

    const metrics = computeDashboardMetrics(txs, CATEGORIES, refDate);

    assert.equal(metrics.velocity.todaySpent, 3000);
    assert.equal(metrics.velocity.todayCount, 1);
    assert.equal(metrics.velocity.last7DaysSpent, 9000); // Dec 3..9
    assert.equal(metrics.velocity.dailyAvg, 3000);
    assert.equal(metrics.velocity.projectedMonthSpend, 93000);
    assert.equal(metrics.velocity.prevMonthSameDaySpent, 20000);
    assert.equal(metrics.velocity.prevMonthTotalSpent, 35000);
    assert.equal(metrics.velocity.paceDeltaAmount, 7000);
    assert.equal(metrics.velocity.paceDeltaPct, 35);
  });

  it("deducts settled shares from spend; unsettled shares still count", () => {
    const settled = "2026-12-08T10:00:00Z";
    const txs: TransactionRecord[] = [
      // buns & burger: ₹300, Josephine's ₹230 settled -> your spend ₹70
      makeTx({
        id: "1",
        kind: "expense",
        amount: 300,
        occurred_on: "2026-12-08",
        category_id: "cat-food",
        shares: [{ person_id: "p1", share_amount: 230, settled_at: settled }],
      }),
      // ₹1,000 with ₹400 still owed -> full ₹1,000 counts
      makeTx({
        id: "2",
        kind: "expense",
        amount: 1000,
        occurred_on: "2026-12-09",
        category_id: "cat-food",
        shares: [{ person_id: "p1", share_amount: 400, settled_at: null }],
      }),
      // fully reimbursed rent -> ₹0, and no ₹0 category slice
      makeTx({
        id: "3",
        kind: "expense",
        amount: 500,
        occurred_on: "2026-12-05",
        category_id: "cat-rent",
        shares: [{ person_id: "p1", share_amount: 500, settled_at: settled }],
      }),
    ];

    const metrics = computeDashboardMetrics(txs, CATEGORIES, refDate);

    assert.equal(metrics.atAGlance.spent, 1070);
    assert.equal(metrics.velocity.todaySpent, 1000);
    assert.equal(metrics.spendingByCategory.length, 1);
    assert.equal(metrics.spendingByCategory[0]?.amount, 1070);
  });

  it("stops current month spendingPace at today's dayOfMonth and sorts categories descending", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "1", kind: "expense", amount: 500, occurred_on: "2026-12-01", category_id: "cat-food" }),
      makeTx({ id: "2", kind: "expense", amount: 2500, occurred_on: "2026-12-09", category_id: "cat-rent" }),
      makeTx({ id: "3", kind: "expense", amount: 1200, occurred_on: "2026-11-15", category_id: "cat-food" }),
    ];

    const metrics = computeDashboardMetrics(txs, CATEGORIES, refDate);

    assert.equal(metrics.spendingByCategory[0]?.name, "Rent");
    assert.equal(metrics.spendingByCategory[0]?.amount, 2500);
    assert.equal(metrics.spendingByCategory[1]?.name, "Food & Dining");
    assert.equal(metrics.spendingByCategory[1]?.amount, 500);

    const day9 = metrics.spendingPace.find((p) => p.day === 9);
    const day10 = metrics.spendingPace.find((p) => p.day === 10);
    const day15 = metrics.spendingPace.find((p) => p.day === 15);
    assert.equal(day9?.current, 3000);
    assert.equal(day10?.current, null);
    assert.equal(day15?.previous, 1200);
  });

  it("builds 6 monthly incomeVsExpense buckets and clamps negative savingsRate to 0", () => {
    const txs: TransactionRecord[] = [
      makeTx({ id: "1", kind: "income", amount: 10000, occurred_on: "2026-12-02", category_id: "cat-salary" }),
      makeTx({ id: "2", kind: "expense", amount: 15000, occurred_on: "2026-12-03", category_id: "cat-rent" }),
      makeTx({ id: "3", kind: "income", amount: 50000, occurred_on: "2026-07-10", category_id: "cat-salary" }),
    ];

    const metrics = computeDashboardMetrics(txs, CATEGORIES, refDate);

    assert.equal(metrics.atAGlance.saved, -5000);
    assert.equal(metrics.atAGlance.savingsRate, 0);
    assert.equal(metrics.incomeVsExpense.length, 6);
    assert.equal(metrics.incomeVsExpense[0]?.monthKey, "2026-07");
    assert.equal(metrics.incomeVsExpense[0]?.income, 50000);
    assert.equal(metrics.incomeVsExpense[5]?.monthKey, "2026-12");
    assert.equal(metrics.incomeVsExpense[5]?.expense, 15000);
  });
});
