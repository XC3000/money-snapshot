"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import {
  computeMonthViewMetrics,
  type MonthContext,
} from "@/lib/analytics/month";
import { formatINR } from "@/lib/format/currency";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { DailySpendChartCard } from "./daily-spend-chart-card";
import { DailySpendingCalendar } from "./daily-spending-calendar";
import { SelectedDayPanel } from "./selected-day-panel";
import { TopDriversCard } from "./top-drivers-card";
import { WhereItWentCard } from "./where-it-went-card";

export function MonthView({
  initialTransactions,
  categories,
  monthContext,
  todayIso,
}: {
  initialTransactions: TransactionRecord[];
  categories: CategoryRecord[];
  monthContext: MonthContext;
  todayIso: string;
}) {
  return (
    <MonthViewContent
      key={monthContext.monthKey}
      initialTransactions={initialTransactions}
      categories={categories}
      monthContext={monthContext}
      todayIso={todayIso}
    />
  );
}

function MonthViewContent({
  initialTransactions,
  categories,
  monthContext,
  todayIso,
}: {
  initialTransactions: TransactionRecord[];
  categories: CategoryRecord[];
  monthContext: MonthContext;
  todayIso: string;
}) {
  const router = useRouter();
  const {
    categories: liveCategories,
    subscribeTransactionEvents,
  } = useQuickAdd();

  const [transactions, setTransactions] =
    useState<TransactionRecord[]>(initialTransactions);
  const [selectedDay, setSelectedDay] = useState<number>(
    monthContext.defaultSelectedDay,
  );

  useEffect(() => {
    setTransactions(initialTransactions);
  }, [initialTransactions]);

  useEffect(() => {
    return subscribeTransactionEvents((event) => {
      if (event.type === "upsert_optimistic") {
        setTransactions((prev) => {
          const exists = prev.some((t) => t.id === event.transaction.id);
          if (exists) {
            return prev.map((t) =>
              t.id === event.transaction.id ? event.transaction : t,
            );
          }
          return [event.transaction, ...prev];
        });
      } else if (event.type === "commit") {
        setTransactions((prev) => {
          const withoutTemp = prev.filter(
            (t) => t.id !== event.tempId && t.id !== event.transaction.id,
          );
          return [event.transaction, ...withoutTemp];
        });
      } else if (event.type === "rollback") {
        setTransactions((prev) => prev.filter((t) => t.id !== event.tempId));
      } else if (event.type === "delete") {
        setTransactions((prev) =>
          prev.filter((t) => t.id !== event.transaction.id),
        );
      } else if (event.type === "restore") {
        setTransactions((prev) => [event.transaction, ...prev]);
      }
    });
  }, [subscribeTransactionEvents]);

  const effectiveCategories =
    liveCategories.length > 0 ? liveCategories : categories;

  const metrics = useMemo(
    () =>
      computeMonthViewMetrics(transactions, effectiveCategories, monthContext),
    [transactions, effectiveCategories, monthContext],
  );

  const safeSelectedDay = Math.min(
    Math.max(1, selectedDay),
    monthContext.daysInMonth,
  );
  const selectedCell = metrics.dailyCells[safeSelectedDay - 1];
  const selectedDayTransactions =
    metrics.transactionsByDay[safeSelectedDay] ?? [];

  function goToMonth(targetKey: string) {
    router.push(`/month?month=${targetKey}`, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Month view"
        title={monthContext.monthTitle}
        action={
          !monthContext.isCurrentMonth ? (
            <Link
              href="/month"
              className="press inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium hover:bg-muted"
            >
              <CalendarCheck className="size-3.5 text-primary" aria-hidden="true" />
              This month
            </Link>
          ) : null
        }
      />

      {/* Month Switcher & Summary Pill */}
      <div className="flex items-center justify-between gap-2 rounded-full border border-border bg-card px-2 py-2 shadow-2xs sm:px-3">
        <button
          type="button"
          onClick={() => goToMonth(monthContext.prevMonthKey)}
          aria-label="Previous month"
          className="press flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs sm:gap-x-6 sm:text-sm">
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">In</span>
            <span className="font-semibold text-income tabular-nums">
              {formatINR(metrics.summary.income)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">Out</span>
            <span className="font-semibold text-expense tabular-nums">
              {formatINR(metrics.summary.spent)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">Saved</span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                metrics.summary.saved < 0
                  ? "text-expense"
                  : "text-foreground",
              )}
            >
              {formatINR(metrics.summary.saved)}
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => goToMonth(monthContext.nextMonthKey)}
          aria-label="Next month"
          className="press flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid items-stretch gap-4 lg:grid-cols-[1.55fr_1fr]">
        <DailySpendingCalendar
          cells={metrics.dailyCells}
          firstWeekdayOffset={monthContext.firstWeekdayOffset}
          selectedDay={safeSelectedDay}
          todayIso={todayIso}
          onSelectDay={setSelectedDay}
          onPrevMonth={() => goToMonth(monthContext.prevMonthKey)}
          onNextMonth={() => goToMonth(monthContext.nextMonthKey)}
        />

        <SelectedDayPanel
          dateIso={selectedCell.dateIso}
          transactions={selectedDayTransactions}
          daySpent={selectedCell.spent}
          dayIncome={selectedCell.income}
        />
      </div>

      <WhereItWentCard
        totalSpent={metrics.summary.spent}
        items={metrics.whereItWent}
        monthStartISO={monthContext.monthStartISO}
        monthEndISO={monthContext.monthEndISO}
        prevMonthShort={monthContext.prevMonthShort}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <DailySpendChartCard
          monthShort={monthContext.monthShort}
          cells={metrics.dailyCells}
          dailyAverage={metrics.dailyAverage}
          selectedDay={safeSelectedDay}
          onSelectDay={setSelectedDay}
        />

        <TopDriversCard
          topExpenses={metrics.topExpenses}
          frequentNotes={metrics.frequentNotes}
          categories={effectiveCategories}
        />
      </div>
    </div>
  );
}
