"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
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
import { SelectedDayPanel, SelectedDaySheet } from "./selected-day-panel";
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
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingDirection, setPendingDirection] = useState<
    "prev" | "next" | "current" | null
  >(null);

  useEffect(() => {
    router.prefetch(`/month?month=${monthContext.prevMonthKey}`, {
      kind: "full",
    });
    router.prefetch(`/month?month=${monthContext.nextMonthKey}`, {
      kind: "full",
    });
  }, [router, monthContext.prevMonthKey, monthContext.nextMonthKey]);

  const activeDirection = isPending ? pendingDirection : null;

  function navigateToMonth(
    targetKey: string,
    direction: "prev" | "next" | "current",
  ) {
    if (isPending || targetKey === monthContext.monthKey) return;
    setPendingDirection(direction);
    startTransition(() => {
      const targetUrl =
        direction === "current" ? "/month" : `/month?month=${targetKey}`;
      router.push(targetUrl, { scroll: false });
    });
  }

  return (
    <MonthViewContent
      key={monthContext.monthKey}
      initialTransactions={initialTransactions}
      categories={categories}
      monthContext={monthContext}
      todayIso={todayIso}
      isNavigating={isPending}
      activeDirection={activeDirection}
      onNavigate={navigateToMonth}
    />
  );
}

function MonthViewContent({
  initialTransactions,
  categories,
  monthContext,
  todayIso,
  isNavigating,
  activeDirection,
  onNavigate,
}: {
  initialTransactions: TransactionRecord[];
  categories: CategoryRecord[];
  monthContext: MonthContext;
  todayIso: string;
  isNavigating: boolean;
  activeDirection: "prev" | "next" | "current" | null;
  onNavigate: (
    targetKey: string,
    direction: "prev" | "next" | "current",
  ) => void;
}) {
  const {
    categories: liveCategories,
    subscribeTransactionEvents,
  } = useQuickAdd();

  const [transactions, setTransactions] =
    useState<TransactionRecord[]>(initialTransactions);
  const [selectedDay, setSelectedDay] = useState<number>(
    monthContext.defaultSelectedDay,
  );
  const [isDaySheetOpen, setIsDaySheetOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setIsDaySheetOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function handleSelectDay(day: number) {
    setSelectedDay(day);
    if (
      typeof window !== "undefined" &&
      !window.matchMedia("(min-width: 1024px)").matches
    ) {
      setIsDaySheetOpen(true);
    }
  }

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

  return (
    <div className="flex w-full min-w-0 flex-col gap-5" aria-busy={isNavigating}>
      <PageHeader
        eyebrow="Month view"
        title={monthContext.monthTitle}
        action={
          !monthContext.isCurrentMonth ? (
            <button
              type="button"
              disabled={isNavigating}
              onClick={() => onNavigate("", "current")}
              className="press inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
            >
              {activeDirection === "current" ? (
                <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
              ) : (
                <CalendarCheck className="size-3.5 text-primary" aria-hidden="true" />
              )}
              This month
            </button>
          ) : null
        }
      />

      {/* Month Switcher & Summary Pill */}
      <div className="flex items-center justify-between gap-2 rounded-full border border-border bg-card px-2 py-2 shadow-2xs sm:px-3">
        <button
          type="button"
          disabled={isNavigating}
          onClick={() => onNavigate(monthContext.prevMonthKey, "prev")}
          aria-label="Previous month"
          className="press flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-45"
        >
          {activeDirection === "prev" ? (
            <Loader2 className="size-4 animate-spin text-foreground" aria-hidden="true" />
          ) : (
            <ChevronLeft className="size-4" aria-hidden="true" />
          )}
        </button>

        <div
          className={cn(
            "flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs transition-opacity duration-150 sm:gap-x-6 sm:text-sm",
            isNavigating && "opacity-60",
          )}
        >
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
          disabled={isNavigating}
          onClick={() => onNavigate(monthContext.nextMonthKey, "next")}
          aria-label="Next month"
          className="press flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-45"
        >
          {activeDirection === "next" ? (
            <Loader2 className="size-4 animate-spin text-foreground" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <div
        className={cn(
          "flex w-full min-w-0 flex-col gap-5 transition-opacity duration-150",
          isNavigating && "pointer-events-none opacity-55 select-none",
        )}
      >
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[1.55fr_1fr]">
          <DailySpendingCalendar
            cells={metrics.dailyCells}
            firstWeekdayOffset={monthContext.firstWeekdayOffset}
            selectedDay={safeSelectedDay}
            todayIso={todayIso}
            disabled={isNavigating}
            onSelectDay={handleSelectDay}
            onPrevMonth={() => onNavigate(monthContext.prevMonthKey, "prev")}
            onNextMonth={() => onNavigate(monthContext.nextMonthKey, "next")}
          />

          <div className="hidden lg:block">
            <SelectedDayPanel
              dateIso={selectedCell.dateIso}
              transactions={selectedDayTransactions}
              daySpent={selectedCell.spent}
              dayIncome={selectedCell.income}
              disabled={isNavigating}
            />
          </div>
        </div>

        <WhereItWentCard
          totalSpent={metrics.summary.spent}
          items={metrics.whereItWent}
          monthStartISO={monthContext.monthStartISO}
          monthEndISO={monthContext.monthEndISO}
          prevMonthShort={monthContext.prevMonthShort}
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <DailySpendChartCard
            monthShort={monthContext.monthShort}
            cells={metrics.dailyCells}
            dailyAverage={metrics.dailyAverage}
            selectedDay={safeSelectedDay}
            onSelectDay={handleSelectDay}
          />

          <TopDriversCard
            topExpenses={metrics.topExpenses}
            frequentNotes={metrics.frequentNotes}
            categories={effectiveCategories}
          />
        </div>
      </div>

      <SelectedDaySheet
        open={isDaySheetOpen}
        onOpenChange={setIsDaySheetOpen}
        dateIso={selectedCell.dateIso}
        transactions={selectedDayTransactions}
        daySpent={selectedCell.spent}
        dayIncome={selectedCell.income}
      />
    </div>
  );
}
