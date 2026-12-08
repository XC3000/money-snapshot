"use client";

import { CalendarX2, Zap } from "lucide-react";
import { formatINR } from "@/lib/format/currency";
import type { TransactionRecord } from "@/lib/types/finance";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/fields";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { TransactionListRow } from "@/components/features/transactions/transaction-list-row";

function formatDayMeta(
  dateIso: string,
  transactions: TransactionRecord[],
  daySpent: number,
  dayIncome: number,
) {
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

  return { heading, subtitle: parts.join(" · ") };
}

function DayTransactionsBody({
  transactions,
  onAfterRowAction,
}: {
  transactions: TransactionRecord[];
  onAfterRowAction?: () => void;
}) {
  if (transactions.length === 0) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-border/80 bg-muted/25 px-4 py-5 text-sm text-muted-foreground">
        <span className="flex items-center gap-2.5">
          <CalendarX2 className="size-4 shrink-0" aria-hidden="true" />
          No transactions recorded on this day.
        </span>
      </div>
    );
  }

  return (
    <ul
      className="flex flex-col divide-y divide-border"
      onClickCapture={(e) => {
        if (!onAfterRowAction) return;
        const target = e.target as HTMLElement | null;
        if (
          target?.closest("button") &&
          !target.closest("[aria-label^='Delete']") &&
          !target.closest("[data-keep-sheet-open='true']")
        ) {
          onAfterRowAction();
        }
      }}
    >
      {transactions.map((tx) => (
        <TransactionListRow key={tx.id} tx={tx} showDelete />
      ))}
    </ul>
  );
}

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
  const { heading, subtitle } = formatDayMeta(
    dateIso,
    transactions,
    daySpent,
    dayIncome,
  );

  return (
    <Panel
      title={
        <span className="flex flex-col gap-0.5">
          <span>{heading}</span>
          <span className="font-sans text-xs font-normal text-muted-foreground">
            {subtitle}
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
      <DayTransactionsBody transactions={transactions} />
    </Panel>
  );
}

export function SelectedDaySheet({
  open,
  onOpenChange,
  dateIso,
  transactions,
  daySpent,
  dayIncome,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dateIso: string;
  transactions: TransactionRecord[];
  daySpent: number;
  dayIncome: number;
}) {
  const { openQuickExpense } = useQuickAdd();
  const { heading, subtitle } = formatDayMeta(
    dateIso,
    transactions,
    daySpent,
    dayIncome,
  );

  function handleQuickAdd() {
    onOpenChange(false);
    openQuickExpense({ date: dateIso });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent open={open} side="right" className="gap-0">
        <SheetHeader className="border-b border-border">
          <SheetTitle className="font-heading text-lg font-semibold">
            {heading}
          </SheetTitle>
          <SheetDescription>{subtitle}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4">
          <DayTransactionsBody
            transactions={transactions}
            onAfterRowAction={() => onOpenChange(false)}
          />
        </div>

        <div className="border-t border-border p-4">
          <Button
            type="button"
            variant="gold"
            size="lg"
            onClick={handleQuickAdd}
            className="w-full"
          >
            <Zap className="size-4" aria-hidden="true" />
            Quick add expense for this day
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
