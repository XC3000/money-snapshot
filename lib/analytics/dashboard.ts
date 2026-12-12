import { getSpendAmount } from "./spend.ts";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";

export interface MonthAtAGlanceMetrics {
  income: number;
  spent: number;
  saved: number;
  savingsRate: number;
}

export interface SpendVelocityMetrics {
  todaySpent: number;
  todayCount: number;
  last7DaysSpent: number;
  dailyAvg: number;
  projectedMonthSpend: number;
  prevMonthSameDaySpent: number;
  prevMonthTotalSpent: number;
  paceDeltaAmount: number;
  paceDeltaPct: number | null;
}

export interface CategorySpendItem {
  categoryId: string;
  name: string;
  amount: number;
  percentage: number;
  color: string | null;
  icon: string | null;
  paletteIndex: number;
}

export interface SpendingPacePoint {
  day: number;
  current: number | null;
  previous: number;
}

export interface MonthlyCashflowPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
}

export interface DashboardMetrics {
  monthName: string;
  monthShort: string;
  prevMonthName: string;
  prevMonthShort: string;
  todayIso: string;
  dayOfMonth: number;
  daysInMonth: number;
  atAGlance: MonthAtAGlanceMetrics;
  velocity: SpendVelocityMetrics;
  spendingByCategory: CategorySpendItem[];
  spendingPace: SpendingPacePoint[];
  incomeVsExpense: MonthlyCashflowPoint[];
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatLocalDateISO(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getMonthKey(year: number, monthIndex: number): string {
  const d = new Date(year, monthIndex, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function getSixMonthWindowStartISO(referenceDate: Date): string {
  const start = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() - 5,
    1,
  );
  return formatLocalDateISO(start);
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeDashboardMetrics(
  transactions: TransactionRecord[],
  categories: CategoryRecord[],
  referenceDate: Date = new Date(),
): DashboardMetrics {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const dayOfMonth = referenceDate.getDate();
  const daysInMonth = getDaysInMonth(year, month);
  const todayIso = formatLocalDateISO(referenceDate);

  const sevenDaysStart = new Date(year, month, dayOfMonth - 6);
  const sevenDaysStartIso = formatLocalDateISO(sevenDaysStart);

  const currentMonthDate = new Date(year, month, 1);
  const prevMonthDate = new Date(year, month - 1, 1);
  const currentMonthKey = getMonthKey(year, month);
  const prevMonthKey = getMonthKey(year, month - 1);
  const prevDaysInMonth = getDaysInMonth(
    prevMonthDate.getFullYear(),
    prevMonthDate.getMonth(),
  );

  const monthName = currentMonthDate.toLocaleDateString("en-IN", {
    month: "long",
  });
  const monthShort = currentMonthDate.toLocaleDateString("en-IN", {
    month: "short",
  });
  const prevMonthName = prevMonthDate.toLocaleDateString("en-IN", {
    month: "long",
  });
  const prevMonthShort = prevMonthDate.toLocaleDateString("en-IN", {
    month: "short",
  });

  // Build 6-month ordered buckets (oldest -> newest)
  const monthlyBuckets = new Map<string, MonthlyCashflowPoint>();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(year, month - offset, 1);
    const key = getMonthKey(d.getFullYear(), d.getMonth());
    const label = d.toLocaleDateString("en-IN", { month: "short" });
    monthlyBuckets.set(key, {
      monthKey: key,
      label,
      income: 0,
      expense: 0,
    });
  }

  let monthIncome = 0;
  let monthSpent = 0;
  let todaySpent = 0;
  let todayCount = 0;
  let last7DaysSpent = 0;
  let prevMonthTotalSpent = 0;
  let prevMonthSameDaySpent = 0;

  const currentDailyExpense = new Array<number>(daysInMonth + 1).fill(0);
  const prevDailyExpense = new Array<number>(prevDaysInMonth + 1).fill(0);
  const categoryTotals = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.kind === "transfer") continue;
    const rawAmount = Number(tx.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) continue;
    // Your spend: amount minus shares others have settled (see ./spend.ts).
    const amount = getSpendAmount(tx);

    const txMonthKey = tx.occurred_on.slice(0, 7);
    const txDay = Number.parseInt(tx.occurred_on.slice(8, 10), 10);

    const bucket = monthlyBuckets.get(txMonthKey);
    if (bucket) {
      if (tx.kind === "income") {
        bucket.income = roundCurrency(bucket.income + amount);
      } else {
        bucket.expense = roundCurrency(bucket.expense + amount);
      }
    }

    if (txMonthKey === currentMonthKey) {
      if (tx.kind === "income") {
        monthIncome = roundCurrency(monthIncome + amount);
      } else {
        monthSpent = roundCurrency(monthSpent + amount);

        if (txDay >= 1 && txDay <= daysInMonth) {
          currentDailyExpense[txDay] = roundCurrency(
            currentDailyExpense[txDay] + amount,
          );
        }

        const catKey =
          tx.category_id ??
          (tx.shared_settlement?.category_name
            ? `__shared__:${tx.shared_settlement.category_name}`
            : "__uncategorised__");
        categoryTotals.set(
          catKey,
          roundCurrency((categoryTotals.get(catKey) ?? 0) + amount),
        );
      }
    } else if (txMonthKey === prevMonthKey && tx.kind === "expense") {
      prevMonthTotalSpent = roundCurrency(prevMonthTotalSpent + amount);
      if (txDay >= 1 && txDay <= prevDaysInMonth) {
        prevDailyExpense[txDay] = roundCurrency(prevDailyExpense[txDay] + amount);
      }
      if (txDay >= 1 && txDay <= Math.min(dayOfMonth, prevDaysInMonth)) {
        prevMonthSameDaySpent = roundCurrency(prevMonthSameDaySpent + amount);
      }
    }

    if (tx.kind === "expense") {
      if (tx.occurred_on === todayIso) {
        todaySpent = roundCurrency(todaySpent + amount);
        todayCount += 1;
      }
      if (tx.occurred_on >= sevenDaysStartIso && tx.occurred_on <= todayIso) {
        last7DaysSpent = roundCurrency(last7DaysSpent + amount);
      }
    }
  }

  const saved = roundCurrency(monthIncome - monthSpent);
  const savingsRate =
    monthIncome > 0 ? Math.max(0, Math.round((saved / monthIncome) * 100)) : 0;

  const dailyAvg = roundCurrency(monthSpent / Math.max(1, dayOfMonth));
  const projectedMonthSpend = roundCurrency(dailyAvg * daysInMonth);
  const paceDeltaAmount = roundCurrency(monthSpent - prevMonthSameDaySpent);
  const paceDeltaPct =
    prevMonthSameDaySpent > 0
      ? Math.round((paceDeltaAmount / prevMonthSameDaySpent) * 1000) / 10
      : null;

  const categoryMap = new Map(categories.map((cat, idx) => [cat.id, { cat, idx }]));
  const spendingByCategory: CategorySpendItem[] = Array.from(
    categoryTotals.entries(),
  )
    .filter(([, amount]) => amount > 0)
    .map(([catKey, amount], fallbackIdx) => {
      const entry = categoryMap.get(catKey);
      const isSharedFallback = catKey.startsWith("__shared__:");
      return {
        categoryId: catKey,
        name: entry?.cat.name ?? (isSharedFallback ? catKey.slice("__shared__:".length) : "Uncategorised"),
        amount,
        percentage:
          monthSpent > 0 ? Math.round((amount / monthSpent) * 1000) / 10 : 0,
        color: entry?.cat.color ?? null,
        icon: entry?.cat.icon ?? (isSharedFallback ? "users" : "tag"),
        paletteIndex: entry ? entry.idx : fallbackIdx,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const maxChartDays = Math.max(daysInMonth, prevDaysInMonth);
  const spendingPace: SpendingPacePoint[] = [];
  let currentCumulative = 0;
  let prevCumulative = 0;

  for (let day = 1; day <= maxChartDays; day += 1) {
    if (day <= prevDaysInMonth) {
      prevCumulative = roundCurrency(prevCumulative + prevDailyExpense[day]);
    }
    if (day <= dayOfMonth) {
      currentCumulative = roundCurrency(
        currentCumulative + currentDailyExpense[day],
      );
    }

    spendingPace.push({
      day,
      current: day <= dayOfMonth ? currentCumulative : null,
      previous: prevCumulative,
    });
  }

  return {
    monthName,
    monthShort,
    prevMonthName,
    prevMonthShort,
    todayIso,
    dayOfMonth,
    daysInMonth,
    atAGlance: {
      income: monthIncome,
      spent: monthSpent,
      saved,
      savingsRate,
    },
    velocity: {
      todaySpent,
      todayCount,
      last7DaysSpent,
      dailyAvg,
      projectedMonthSpend,
      prevMonthSameDaySpent,
      prevMonthTotalSpent,
      paceDeltaAmount,
      paceDeltaPct,
    },
    spendingByCategory,
    spendingPace,
    incomeVsExpense: Array.from(monthlyBuckets.values()),
  };
}
