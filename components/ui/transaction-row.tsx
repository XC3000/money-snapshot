"use client";

import type { LucideIcon } from "lucide-react";
import { MoneyAmount } from "@/components/ui/money-amount";
import { cn } from "@/lib/utils";

export type TransactionType = "income" | "expense";

interface TransactionRowProps {
  name: string;
  date: string;
  amount: number;
  type: TransactionType;
  icon: LucideIcon;
  isNew?: boolean;
  onClick?: () => void;
  className?: string;
}

export function TransactionRow({
  name,
  date,
  amount,
  type,
  icon: Icon,
  isNew = false,
  onClick,
  className,
}: TransactionRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "press flex w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card p-3.5 text-left transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{name}</p>
          <p className="truncate text-xs text-muted-foreground">{date}</p>
        </div>
      </div>

      <MoneyAmount
        amount={type === "expense" ? -Math.abs(amount) : Math.abs(amount)}
        tone={type === "income" ? "in" : "out"}
        showPlusSign={type === "income"}
        highlightGold={isNew}
        className="shrink-0 text-sm font-semibold"
      />
    </button>
  );
}
