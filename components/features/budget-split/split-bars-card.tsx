"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatINR } from "@/lib/format/currency";
import type { SplitBarItem, SplitBucket } from "@/lib/types/budget-split";
import { cn } from "@/lib/utils";
import { Panel } from "@/components/ui/fields";
import { SPLIT_BUCKET_ICONS } from "./split-icons";

export function SplitBarsCard({
  title = "50/30/20 target vs actual",
  subtitle,
  bars,
  hasIncome,
  selectedBucket,
  onSelectBucket,
  ctaHref,
  ctaLabel = "Adjust in 50/30/20",
}: {
  title?: string;
  subtitle?: string;
  bars: SplitBarItem[];
  hasIncome: boolean;
  selectedBucket?: SplitBucket | null;
  onSelectBucket?: (bucket: SplitBucket | null) => void;
  ctaHref?: string;
  ctaLabel?: string;
}) {
  return (
    <Panel
      title={
        <span className="flex flex-col gap-0.5">
          <span>{title}</span>
          {subtitle ? (
            <span className="font-sans text-xs font-normal text-muted-foreground">
              {subtitle}
            </span>
          ) : null}
        </span>
      }
      className="rounded-3xl"
      action={
        ctaHref ? (
          <Link
            href={ctaHref}
            prefetch={true}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            {ctaLabel}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null
      }
    >
      <div className="flex flex-col gap-4">
        {bars.map((bar) => {
          const Icon = SPLIT_BUCKET_ICONS[bar.bucket];
          const isSelected = selectedBucket === bar.bucket;
          const pctFill =
            bar.targetAmount > 0
              ? Math.min(100, Math.max(0, Math.round((bar.actualAmount / bar.targetAmount) * 100)))
              : bar.actualAmount > 0
                ? 100
                : 0;

          const statusText = !hasIncome
            ? `${bar.shareOfSpendPct}% of expenses`
            : bar.bucket === "savings"
              ? bar.deltaFromTarget >= 0
                ? `${formatINR(bar.deltaFromTarget)} ahead`
                : `${formatINR(Math.abs(bar.deltaFromTarget))} to goal`
              : bar.deltaFromTarget <= 0
                ? `${formatINR(Math.abs(bar.deltaFromTarget))} left`
                : `${formatINR(bar.deltaFromTarget)} over`;

          const barFillColor = !hasIncome
            ? bar.cssVar
            : bar.isOffTarget
              ? bar.bucket === "savings"
                ? "var(--warn)"
                : "var(--expense)"
              : bar.cssVar;

          const content = (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-lg"
                    style={{
                      background: `color-mix(in oklch, ${bar.cssVar} 18%, transparent)`,
                      color: bar.cssVar,
                    }}
                    aria-hidden="true"
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <span className="font-medium text-foreground">
                    {bar.label}
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                    Target {bar.targetPct}%
                    {hasIncome && bar.actualPctOfIncome !== null
                      ? ` · Actual ${bar.actualPctOfIncome}%`
                      : ""}
                  </span>
                </span>

                <span className="flex items-center gap-2 text-xs tabular-nums">
                  <span
                    className={cn(
                      "font-medium",
                      hasIncome && bar.isOffTarget
                        ? bar.bucket === "savings"
                          ? "text-foreground"
                          : "text-expense"
                        : "text-muted-foreground",
                    )}
                  >
                    {statusText}
                  </span>
                  <span className="font-semibold text-foreground">
                    {formatINR(bar.actualAmount)}
                    {hasIncome ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        / {formatINR(bar.targetAmount)}
                      </span>
                    ) : null}
                  </span>
                </span>
              </div>

              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-muted/80"
                role="progressbar"
                aria-valuenow={hasIncome ? pctFill : bar.shareOfSpendPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${bar.label} split progress`}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${Math.max(
                      bar.actualAmount > 0 ? 3 : 0,
                      hasIncome ? pctFill : bar.shareOfSpendPct,
                    )}%`,
                    background: barFillColor,
                  }}
                />
              </div>
            </div>
          );

          if (!onSelectBucket) {
            return <div key={bar.bucket}>{content}</div>;
          }

          return (
            <button
              key={bar.bucket}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectBucket(isSelected ? null : bar.bucket)}
              className={cn(
                "press rounded-2xl p-2 -m-2 text-left transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                isSelected && "bg-secondary/40 ring-1 ring-primary",
              )}
            >
              {content}
            </button>
          );
        })}
      </div>
    </Panel>
  );
}
