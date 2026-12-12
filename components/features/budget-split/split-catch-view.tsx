"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { MonthContext } from "@/lib/analytics/month";
import { formatINR } from "@/lib/format/currency";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import {
  applyOptimisticTransactionEvent,
  useQuickAdd,
} from "@/components/features/transactions/quick-add-provider";
import { useBudgetSplit } from "./budget-split-provider";
import { BudgetSplitSection } from "./budget-split-section";
import { getSpendAmount } from "@/lib/analytics/spend";

export function SplitCatchView({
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

  const { categories: liveCategories, subscribeTransactionEvents } =
    useQuickAdd();
  const { getPlan } = useBudgetSplit();
  const [transactions, setTransactions] =
    useState<TransactionRecord[]>(initialTransactions);

  useEffect(() => {
    setTransactions(initialTransactions);
  }, [initialTransactions]);

  useEffect(() => {
    return subscribeTransactionEvents((event) => {
      setTransactions((prev) => applyOptimisticTransactionEvent(prev, event));
    });
  }, [subscribeTransactionEvents]);

  useEffect(() => {
    router.prefetch(`/split?month=${monthContext.prevMonthKey}`, {
      kind: "full",
    });
    router.prefetch(`/split?month=${monthContext.nextMonthKey}`, {
      kind: "full",
    });
  }, [router, monthContext.prevMonthKey, monthContext.nextMonthKey]);

  function navigateToMonth(
    targetKey: string,
    direction: "prev" | "next" | "current",
  ) {
    if (isPending || targetKey === monthContext.monthKey) return;
    setPendingDirection(direction);
    startTransition(() => {
      const targetUrl =
        direction === "current" ? "/split" : `/split?month=${targetKey}`;
      router.push(targetUrl, { scroll: false });
    });
  }

  const effectiveCategories =
    liveCategories.length > 0 ? liveCategories : categories;
  const activeDirection = isPending ? pendingDirection : null;

  const { dbIncome, dbSpent } = useMemo(() => {
    let income = 0;
    let spent = 0;
    for (const tx of transactions) {
      if (tx.occurred_on.slice(0, 7) !== monthContext.monthKey) continue;
      const amt = Number(tx.amount);
      if (!Number.isFinite(amt) || amt <= 0) continue;
      if (tx.kind === "income") income += amt;
      else if (tx.kind === "expense") spent += getSpendAmount(tx);
    }
    return { dbIncome: income, dbSpent: spent };
  }, [transactions, monthContext.monthKey]);

  const plan = getPlan(monthContext.monthKey);
  const liveIncome = plan && plan.income > 0 ? plan.income : dbIncome;
  const liveNet = liveIncome - dbSpent;

  return (
    <div className="flex w-full min-w-0 flex-col gap-5" aria-busy={isPending}>
      <PageHeader
        eyebrow="50/30/20 Split"
        title={monthContext.monthTitle}
        action={
          !monthContext.isCurrentMonth ? (
            <button
              type="button"
              disabled={isPending}
              onClick={() => navigateToMonth("", "current")}
              className="press inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
            >
              {activeDirection === "current" ? (
                <Loader2
                  className="size-3.5 animate-spin text-primary"
                  aria-hidden="true"
                />
              ) : (
                <CalendarCheck
                  className="size-3.5 text-primary"
                  aria-hidden="true"
                />
              )}
              This month
            </button>
          ) : null
        }
      />

      {/* Month Switcher & Real-Time Catch Pill */}
      <div className="flex items-center justify-between gap-2 rounded-full border border-border bg-card px-2 py-2 shadow-2xs sm:px-3">
        <button
          type="button"
          disabled={isPending}
          onClick={() => navigateToMonth(monthContext.prevMonthKey, "prev")}
          aria-label="Previous month"
          className="press flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-45"
        >
          {activeDirection === "prev" ? (
            <Loader2
              className="size-4 animate-spin text-foreground"
              aria-hidden="true"
            />
          ) : (
            <ChevronLeft className="size-4" aria-hidden="true" />
          )}
        </button>

        <div
          className={cn(
            "flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs transition-opacity duration-150 sm:gap-x-6 sm:text-sm",
            isPending && "opacity-60",
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">
              {plan && plan.income > 0 ? "Input In" : "DB In"}
            </span>
            <span className="font-semibold text-income tabular-nums">
              {formatINR(liveIncome)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">DB Out</span>
            <span className="font-semibold text-expense tabular-nums">
              {formatINR(dbSpent)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">Left</span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                liveNet < 0 ? "text-expense" : "text-foreground",
              )}
            >
              {formatINR(liveNet)}
            </span>
          </span>
        </div>

        <button
          type="button"
          disabled={isPending}
          onClick={() => navigateToMonth(monthContext.nextMonthKey, "next")}
          aria-label="Next month"
          className="press flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-45"
        >
          {activeDirection === "next" ? (
            <Loader2
              className="size-4 animate-spin text-foreground"
              aria-hidden="true"
            />
          ) : (
            <ChevronRight className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <div
        className={cn(
          "transition-opacity duration-150",
          isPending && "pointer-events-none opacity-55 select-none",
        )}
      >
        <BudgetSplitSection
          key={monthContext.monthKey}
          transactions={transactions}
          categories={effectiveCategories}
          monthContext={monthContext}
          todayIso={todayIso}
          mode="catch"
        />
      </div>
    </div>
  );
}
