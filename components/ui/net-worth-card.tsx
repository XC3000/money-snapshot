"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { CountUp } from "@/components/ui/count-up";
import { Skeleton } from "@/components/ui/skeleton";
import { formatINR } from "@/lib/format/currency";
import { cn } from "@/lib/utils";

interface AccountBreakdownItem {
  label: string;
  amount: number;
}

interface NetWorthCardProps {
  amount: number;
  monthlyDelta: number;
  label?: string;
  deltaLabel?: string;
  breakdown?: AccountBreakdownItem[];
  isLoading?: boolean;
  className?: string;
}

/**
 * Emerald hero Net Worth card matching `/Users/richard/Downloads/project`.
 */
export function NetWorthCard({
  amount,
  monthlyDelta,
  label = "Net worth",
  deltaLabel = "since last month",
  breakdown = [],
  isLoading = false,
  className,
}: NetWorthCardProps) {
  if (isLoading) {
    return (
      <section
        aria-busy="true"
        aria-label={label}
        className={cn(
          "rounded-3xl border border-border bg-card p-6 md:p-7",
          className,
        )}
      >
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-3 h-12 w-56" />
        <Skeleton className="mt-4 h-6 w-48" />
      </section>
    );
  }

  const up = monthlyDelta >= 0;
  const base = amount - monthlyDelta;
  const pct = base !== 0 ? monthlyDelta / Math.abs(base) : 0;

  return (
    <section
      aria-labelledby="net-worth-title"
      className={cn(
        "relative flex flex-col gap-5 overflow-hidden rounded-3xl bg-primary p-6 text-primary-foreground md:p-7",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h2
            id="net-worth-title"
            className="text-sm font-medium text-primary-foreground/80"
          >
            {label}
          </h2>
          <CountUp
            value={amount}
            duration={1100}
            className="font-heading text-4xl font-semibold tracking-tight md:text-5xl"
          />
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold",
                up
                  ? "bg-primary-foreground/15"
                  : "bg-expense/90 text-primary-foreground",
              )}
            >
              {up ? (
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              ) : (
                <ArrowDownRight className="size-3.5" aria-hidden="true" />
              )}
              {up ? "+" : "−"}
              {formatINR(Math.abs(monthlyDelta))} (
              {Math.abs(Math.round(pct * 1000) / 10)}%)
            </span>
            <span className="text-primary-foreground/80">{deltaLabel}</span>
          </p>
        </div>
      </div>

      {breakdown.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {breakdown.map((b) => (
            <li
              key={b.label}
              className="flex items-center gap-2 rounded-full bg-primary-foreground/12 px-3 py-1.5 text-xs"
            >
              <span className="text-primary-foreground/85">{b.label}</span>
              <span className="font-semibold tabular-nums">
                {formatINR(b.amount)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
