import { getSpendAmount } from "./spend.ts";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";

export interface MonthContext {
  year: number;
  monthIndex: number;
  monthKey: string;
  monthTitle: string;
  monthName: string;
  monthShort: string;
  prevMonthKey: string;
  prevMonthShort: string;
  nextMonthKey: string;
  prevMonthStartISO: string;
  monthStartISO: string;
  monthEndISO: string;
  daysInMonth: number;
  firstWeekdayOffset: number; // 0 = Mon .. 6 = Sun
  isCurrentMonth: boolean;
  defaultSelectedDay: number;
  elapsedDays: number;
}

export interface DailySpendCell {
  day: number;
  dateIso: string;
  spent: number;
  income: number;
  txCount: number;
  intensityTier: 0 | 1 | 2 | 3 | 4;
}

export interface WhereItWentItem {
  categoryId: string;
  name: string;
  icon: string | null;
  color: string | null;
  paletteIndex: number;
  amount: number;
  sharePct: number;
  prevAmount: number;
  momDeltaPct: number | null;
}

export interface FrequentSpendItem {
  key: string;
  label: string;
  count: number;
  totalAmount: number;
  categoryId: string | null;
}

export interface MonthViewMetrics {
  summary: {
    income: number;
    spent: number;
    saved: number;
  };
  dailyCells: DailySpendCell[];
  transactionsByDay: Record<number, TransactionRecord[]>;
  dailyAverage: number;
  whereItWent: WhereItWentItem[];
  topExpenses: TransactionRecord[];
  frequentNotes: FrequentSpendItem[];
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function parseMonthParam(
  rawMonth?: string | null,
  referenceDate: Date = new Date(),
): MonthContext {
  let year = referenceDate.getFullYear();
  let monthIndex = referenceDate.getMonth();

  if (rawMonth) {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(rawMonth.trim());
    if (match) {
      const parsedYear = Number.parseInt(match[1], 10);
      const parsedMonthIndex = Number.parseInt(match[2], 10) - 1;
      if (parsedYear >= 1900 && parsedYear <= 2100) {
        year = parsedYear;
        monthIndex = parsedMonthIndex;
      }
    }
  }

  const firstDay = new Date(year, monthIndex, 1);
  const prevDate = new Date(year, monthIndex - 1, 1);
  const nextDate = new Date(year, monthIndex + 1, 1);

  const monthKey = `${firstDay.getFullYear()}-${pad2(firstDay.getMonth() + 1)}`;
  const prevMonthKey = `${prevDate.getFullYear()}-${pad2(prevDate.getMonth() + 1)}`;
  const nextMonthKey = `${nextDate.getFullYear()}-${pad2(nextDate.getMonth() + 1)}`;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const isCurrentMonth =
    year === referenceDate.getFullYear() &&
    monthIndex === referenceDate.getMonth();
  const defaultSelectedDay = isCurrentMonth ? referenceDate.getDate() : 1;

  return {
    year,
    monthIndex,
    monthKey,
    monthTitle: firstDay.toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    }),
    monthName: firstDay.toLocaleDateString("en-IN", { month: "long" }),
    monthShort: firstDay.toLocaleDateString("en-IN", { month: "short" }),
    prevMonthKey,
    prevMonthShort: prevDate.toLocaleDateString("en-IN", { month: "short" }),
    nextMonthKey,
    prevMonthStartISO: `${prevMonthKey}-01`,
    monthStartISO: `${monthKey}-01`,
    monthEndISO: `${monthKey}-${pad2(daysInMonth)}`,
    daysInMonth,
    firstWeekdayOffset: (firstDay.getDay() + 6) % 7,
    isCurrentMonth,
    defaultSelectedDay,
    elapsedDays: isCurrentMonth ? referenceDate.getDate() : daysInMonth,
  };
}

function getHeatmapTier(spent: number, maxSpent: number): 0 | 1 | 2 | 3 | 4 {
  if (spent <= 0 || maxSpent <= 0) return 0;
  const ratio = spent / maxSpent;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export function computeMonthViewMetrics(
  transactions: TransactionRecord[],
  categories: CategoryRecord[],
  context: MonthContext,
): MonthViewMetrics {
  let income = 0;
  let spent = 0;

  const dailySpent = new Array<number>(context.daysInMonth + 1).fill(0);
  const dailyIncome = new Array<number>(context.daysInMonth + 1).fill(0);
  const transactionsByDay: Record<number, TransactionRecord[]> = {};

  const currentCatTotals = new Map<string, number>();
  const prevCatTotals = new Map<string, number>();
  const monthExpenses: TransactionRecord[] = [];
  const noteGroups = new Map<
    string,
    { label: string; count: number; totalAmount: number; categoryId: string | null }
  >();

  for (const tx of transactions) {
    const rawAmount = Number(tx.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) continue;
    // Your spend: amount minus shares others have settled (see ./spend.ts).
    const amount = getSpendAmount(tx);

    const txMonthKey = tx.occurred_on.slice(0, 7);

    if (txMonthKey === context.monthKey) {
      const txDay = Number.parseInt(tx.occurred_on.slice(8, 10), 10);
      if (txDay >= 1 && txDay <= context.daysInMonth) {
        if (!transactionsByDay[txDay]) transactionsByDay[txDay] = [];
        transactionsByDay[txDay].push(tx);

        if (tx.kind === "expense") {
          dailySpent[txDay] = roundCurrency(dailySpent[txDay] + amount);
        } else if (tx.kind === "income") {
          dailyIncome[txDay] = roundCurrency(dailyIncome[txDay] + amount);
        }
      }

      if (tx.kind === "income") {
        income = roundCurrency(income + amount);
      } else if (tx.kind === "expense") {
        spent = roundCurrency(spent + amount);
        monthExpenses.push(tx);

        const catKey =
          tx.category_id ??
          (tx.shared_settlement?.category_name
            ? `__shared__:${tx.shared_settlement.category_name}`
            : "__uncategorised__");
        currentCatTotals.set(
          catKey,
          roundCurrency((currentCatTotals.get(catKey) ?? 0) + amount),
        );

        const cleanTitle = tx.title?.trim().replace(/\s+/g, " ");
        if (cleanTitle) {
          const groupKey = cleanTitle.toLowerCase();
          const existing = noteGroups.get(groupKey);
          if (existing) {
            existing.count += 1;
            existing.totalAmount = roundCurrency(existing.totalAmount + amount);
          } else {
            noteGroups.set(groupKey, {
              label: cleanTitle,
              count: 1,
              totalAmount: roundCurrency(amount),
              categoryId: tx.category_id,
            });
          }
        }
      }
    } else if (txMonthKey === context.prevMonthKey && tx.kind === "expense") {
      const catKey =
        tx.category_id ??
        (tx.shared_settlement?.category_name
          ? `__shared__:${tx.shared_settlement.category_name}`
          : "__uncategorised__");
      prevCatTotals.set(
        catKey,
        roundCurrency((prevCatTotals.get(catKey) ?? 0) + amount),
      );
    }
  }

  for (const dayKey of Object.keys(transactionsByDay)) {
    const d = Number(dayKey);
    transactionsByDay[d].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    );
  }

  const maxDailySpent = Math.max(0, ...dailySpent);
  const dailyCells: DailySpendCell[] = [];
  for (let day = 1; day <= context.daysInMonth; day += 1) {
    const daySpent = dailySpent[day];
    dailyCells.push({
      day,
      dateIso: `${context.monthKey}-${pad2(day)}`,
      spent: daySpent,
      income: dailyIncome[day],
      txCount: transactionsByDay[day]?.length ?? 0,
      intensityTier: getHeatmapTier(daySpent, maxDailySpent),
    });
  }

  const categoryMap = new Map(
    categories.map((cat, idx) => [cat.id, { cat, idx }]),
  );

  const whereItWent: WhereItWentItem[] = Array.from(currentCatTotals.entries())
    .filter(([, amount]) => amount > 0)
    .map(([catKey, amount], fallbackIdx) => {
      const entry = categoryMap.get(catKey);
      const isSharedFallback = catKey.startsWith("__shared__:");
      const prevAmount = prevCatTotals.get(catKey) ?? 0;
      const momDeltaPct =
        prevAmount > 0
          ? Math.round(((amount - prevAmount) / prevAmount) * 100)
          : null;

      return {
        categoryId: catKey,
        name:
          entry?.cat.name ??
          (isSharedFallback
            ? catKey.slice("__shared__:".length)
            : "Uncategorised"),
        icon: entry?.cat.icon ?? (isSharedFallback ? "users" : "tag"),
        color: entry?.cat.color ?? null,
        paletteIndex: entry ? entry.idx : fallbackIdx,
        amount,
        sharePct: spent > 0 ? Math.round((amount / spent) * 100) : 0,
        prevAmount,
        momDeltaPct,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const topExpenses = [...monthExpenses]
    .sort((a, b) => getSpendAmount(b) - getSpendAmount(a))
    .slice(0, 5);

  const frequentNotes: FrequentSpendItem[] = Array.from(noteGroups.entries())
    .filter(([, group]) => group.count >= 2)
    .map(([key, group]) => ({
      key,
      ...group,
    }))
    .sort((a, b) => b.count - a.count || b.totalAmount - a.totalAmount)
    .slice(0, 5);

  return {
    summary: {
      income,
      spent,
      saved: roundCurrency(income - spent),
    },
    dailyCells,
    transactionsByDay,
    dailyAverage: roundCurrency(spent / Math.max(1, context.elapsedDays)),
    whereItWent,
    topExpenses,
    frequentNotes,
  };
}
