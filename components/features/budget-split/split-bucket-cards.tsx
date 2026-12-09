"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatINR } from "@/lib/format/currency";
import type { SplitBarItem, SplitBucket } from "@/lib/types/budget-split";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { CountUp } from "@/components/ui/count-up";
import { SPLIT_BUCKET_ICONS } from "./split-icons";

export function SplitBucketCards({
  bars,
  hasIncome,
  selectedBucket,
  prevMonthShort,
  onSelectBucket,
}: {
  bars: SplitBarItem[];
  hasIncome: boolean;
  selectedBucket: SplitBucket | null;
  prevMonthShort: string;
  onSelectBucket: (bucket: SplitBucket | null) => void;
}) {
  return (
    <div className="stagger grid grid-cols-1 gap-3 sm:grid-cols-3">
      {bars.map((item) => {
        const Icon = SPLIT_BUCKET_ICONS[item.bucket];
        const isSelected = selectedBucket === item.bucket;
        const hasDelta = item.momDeltaPct !== null && item.momDeltaPct !== 0;
        const isLower = (item.momDeltaPct ?? 0) < 0;

        return (
          <button
            key={item.bucket}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelectBucket(isSelected ? null : item.bucket)}
            className="press rounded-2xl text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Card
              size="sm"
              className={cn(
                "h-full transition-colors hover:bg-muted/30",
                isSelected && "border-primary bg-secondary/40 ring-1 ring-primary",
              )}
            >
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        background: `color-mix(in oklch, ${item.cssVar} 18%, transparent)`,
                        color: item.cssVar,
                      }}
                      aria-hidden="true"
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="flex flex-col">
                      <span className="font-heading text-sm font-semibold text-foreground">
                        {item.label}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {item.transactionCount}{" "}
                        {item.transactionCount === 1 ? "entry" : "entries"} ·
                        Target {item.targetPct}%
                      </span>
                    </div>
                  </div>

                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                    {hasIncome && item.actualPctOfIncome !== null
                      ? `${item.actualPctOfIncome}%`
                      : `${item.shareOfSpendPct}%`}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <CountUp
                    value={item.actualAmount}
                    className="font-heading text-xl font-semibold text-foreground"
                  />

                  {hasDelta ? (
                    <span
                      title={`Compared to ${prevMonthShort}: ${formatINR(item.prevAmount)}`}
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                        isLower
                          ? "bg-income/12 text-income"
                          : "bg-expense/12 text-expense",
                      )}
                    >
                      {isLower ? (
                        <ArrowDownRight className="size-3" aria-hidden="true" />
                      ) : (
                        <ArrowUpRight className="size-3" aria-hidden="true" />
                      )}
                      {Math.abs(item.momDeltaPct ?? 0)}%
                    </span>
                  ) : null}
                </div>

                <p className="line-clamp-1 text-[11px] text-muted-foreground">
                  {item.description}
                </p>
              </CardContent>
            </Card>
          </button>
        );
      })}
    </div>
  );
}
