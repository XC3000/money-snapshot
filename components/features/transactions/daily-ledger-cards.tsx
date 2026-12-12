"use client";

import { useMemo } from "react";
import { AnimatePresence } from "motion/react";
import { formatINR } from "@/lib/format/currency";
import type { TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { TransactionListRow } from "./transaction-list-row";
import { getSpendAmount } from "@/lib/analytics/spend";

export function groupTransactionsByDay(
  transactions: TransactionRecord[],
): [string, TransactionRecord[]][] {
  const map = new Map<string, TransactionRecord[]>();
  for (const tx of transactions) {
    const bucket = map.get(tx.occurred_on) ?? [];
    bucket.push(tx);
    map.set(tx.occurred_on, bucket);
  }
  return Array.from(map.entries());
}

function previousDateISO(todayIso: string): string {
  const d = new Date(`${todayIso}T00:00:00`);
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getDayMeta(iso: string, todayIso: string, yesterdayIso: string) {
  const date = new Date(`${iso}T00:00:00`);
  const dayNum = String(date.getDate()).padStart(2, "0");
  const weekday = date.toLocaleDateString("en-IN", { weekday: "short" });
  const monthYear = date.toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });
  const dow = date.getDay();
  const relative =
    iso === todayIso ? "Today" : iso === yesterdayIso ? "Yesterday" : null;

  return { dayNum, weekday, monthYear, dow, relative };
}

/**
 * Shared day-grouped ledger cards (`07 [Mon]` + daily In/Out totals + 3-column rows).
 * Used on both `/transactions` and Dashboard's Recent Transactions panel.
 */
export function DailyLedgerCards({
  groups,
  todayIso,
  showMonthInHeader = false,
  showDelete = false,
  recentCommitId = null,
  className,
}: {
  groups: [string, TransactionRecord[]][];
  todayIso: string;
  showMonthInHeader?: boolean;
  showDelete?: boolean;
  recentCommitId?: string | null;
  className?: string;
}) {
  const yesterdayIso = useMemo(() => previousDateISO(todayIso), [todayIso]);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {groups.map(([date, list]) => {
        const dayIncome = list
          .filter((t) => t.kind === "income")
          .reduce((s, t) => s + t.amount, 0);
        const dayExpense = list
          .filter((t) => t.kind === "expense")
          .reduce((s, t) => s + getSpendAmount(t), 0);
        const { dayNum, weekday, monthYear, dow, relative } = getDayMeta(
          date,
          todayIso,
          yesterdayIso,
        );

        return (
          <section
            key={date}
            className="overflow-hidden rounded-2xl border border-border bg-card"
          >
            <header className="flex items-center justify-between gap-3 border-b border-border/80 bg-muted/25 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-heading text-base font-bold tracking-tight tabular-nums sm:text-lg">
                  {dayNum}
                </span>
                <span
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
                    dow === 0
                      ? "bg-expense/15 text-expense"
                      : dow === 6
                        ? "bg-chart-4/15 text-chart-4"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {weekday}
                </span>
                {showMonthInHeader ? (
                  <span className="truncate text-xs text-muted-foreground">
                    {monthYear}
                  </span>
                ) : null}
                {relative ? (
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                    {relative}
                  </span>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-4 text-xs font-semibold tabular-nums sm:gap-6">
                <span
                  className={cn(
                    dayIncome > 0
                      ? "text-income"
                      : "text-muted-foreground/70",
                  )}
                >
                  {formatINR(dayIncome)}
                </span>
                <span
                  className={cn(
                    dayExpense > 0
                      ? "text-expense"
                      : "text-muted-foreground/70",
                  )}
                >
                  {formatINR(dayExpense)}
                </span>
              </div>
            </header>

            <ul className="flex flex-col divide-y divide-border/70 px-1 py-0.5">
              <AnimatePresence initial={false}>
                {list.map((tx) => (
                  <TransactionListRow
                    key={tx.id}
                    tx={tx}
                    showDelete={showDelete}
                    isNew={tx.id === recentCommitId}
                  />
                ))}
              </AnimatePresence>
            </ul>
          </section>
        );
      })}
    </div>
  );
}
