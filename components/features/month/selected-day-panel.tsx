"use client";

import { CalendarX2, Zap } from "lucide-react";
import { formatINR } from "@/lib/format/currency";
import type { TransactionRecord } from "@/lib/types/finance";
import { Panel } from "@/components/ui/fields";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { TransactionListRow } from "@/components/features/transactions/transaction-list-row";

export function SelectedDayPanel({
  dateIso,
  transactions,
  daySpent,
  dayIncome,
  disabled = false,
}: {
  dateIso: string;
  transactions: TransactionRecord[];
  daySpent: number;
  dayIncome: number;
  disabled?: boolean;
}) {
  const { openQuickExpense } = useQuickAdd();

  const heading = new Date(`${dateIso}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const parts = [
    `${transactions.length} ${transactions.length === 1 ? "transaction" : "transactions"}`,
  ];
  if (daySpent > 0) parts.push(`${formatINR(daySpent)} spent`);
  if (dayIncome > 0) parts.push(`+${formatINR(dayIncome)} in`);

  return (
    <Panel
      title={
        <span className="flex flex-col gap-0.5">
          <span>{heading}</span>
          <span className="font-sans text-xs font-normal text-muted-foreground">
            {parts.join(" · ")}
          </span>
        </span>
      }
      className="h-full rounded-3xl"
      action={
        <button
          type="button"
          disabled={disabled}
          onClick={() => openQuickExpense({ date: dateIso })}
          aria-label="Quick add expense"
          title="Quick add expense"
          className="press inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
        >
          <Zap className="size-3.5 text-expense" aria-hidden="true" />
          <span>Quick</span>
        </button>
      }
    >
      {transactions.length === 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-border/80 bg-muted/25 px-4 py-5 text-sm text-muted-foreground">
          <span className="flex items-center gap-2.5">
            <CalendarX2 className="size-4 shrink-0" aria-hidden="true" />
            No transactions recorded on this day.
          </span>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {transactions.map((tx) => (
            <TransactionListRow key={tx.id} tx={tx} showDelete />
          ))}
        </ul>
      )}
    </Panel>
  );
}
