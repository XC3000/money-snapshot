"use client";

import dynamic from "next/dynamic";
import {
  SPLIT_BUCKET_META,
  SPLIT_BUCKET_ORDER,
} from "@/lib/analytics/budget-split";
import type { WeeklySplitPoint } from "@/lib/types/budget-split";
import { Panel } from "@/components/ui/fields";
import {
  ChartContainer,
  ChartPlotSkeleton,
} from "@/components/features/dashboard/chart-shell";

const SplitWeeklyPlot = dynamic(
  () => import("./split-weekly-plot").then((m) => m.SplitWeeklyPlot),
  { ssr: false, loading: ChartPlotSkeleton },
);

export function SplitWeeklyChart({
  data,
  monthShort,
}: {
  data: WeeklySplitPoint[];
  monthShort: string;
}) {
  const hasAnySpend = data.some((d) => d.total > 0);

  return (
    <Panel
      title={
        <span className="flex flex-col gap-0.5">
          <span>Weekly 50/30/20 rhythm</span>
          <span className="font-sans text-xs font-normal text-muted-foreground">
            Weeks 1–5 in {monthShort} across Needs, Wants, and Savings entries
          </span>
        </span>
      }
      className="rounded-3xl"
      action={
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-muted-foreground">
          {SPLIT_BUCKET_ORDER.map((bucket) => {
            const meta = SPLIT_BUCKET_META[bucket];
            return (
              <span key={bucket} className="inline-flex items-center gap-1">
                <span
                  className="size-2 rounded-full"
                  style={{ background: meta.cssVar }}
                  aria-hidden="true"
                />
                {meta.label}
              </span>
            );
          })}
        </div>
      }
    >
      {!hasAnySpend ? (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-border bg-muted/25 px-4 text-center text-sm text-muted-foreground">
          No expense transactions recorded for {monthShort} yet.
        </div>
      ) : (
        <ChartContainer heightClass="h-60">
          <SplitWeeklyPlot data={data} />
        </ChartContainer>
      )}
    </Panel>
  );
}
