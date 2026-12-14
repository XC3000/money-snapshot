"use client";

import dynamic from "next/dynamic";
import type { SpendingPacePoint } from "@/lib/analytics/dashboard";
import { Panel } from "@/components/ui/fields";
import { ChartContainer, ChartPlotSkeleton } from "./chart-shell";

const SpendingPacePlot = dynamic(
  () => import("./spending-pace-plot").then((m) => m.SpendingPacePlot),
  { ssr: false, loading: ChartPlotSkeleton },
);

export function SpendingPaceCard({
  monthShort,
  prevMonthShort,
  data,
}: {
  monthShort: string;
  prevMonthShort: string;
  data: SpendingPacePoint[];
}) {
  return (
    <Panel
      title={
        <span className="flex flex-col gap-0.5">
          <span>Spending pace</span>
          <span className="font-sans text-xs font-normal text-muted-foreground">
            Cumulative spend by day of month
          </span>
        </span>
      }
      className="rounded-3xl"
      action={
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-0.5 w-3.5 rounded-full bg-expense"
              aria-hidden="true"
            />
            {monthShort}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-0.5 w-3.5 border-t-2 border-dashed border-muted-foreground/70"
              aria-hidden="true"
            />
            {prevMonthShort}
          </span>
        </div>
      }
    >
      <ChartContainer heightClass="h-60">
        <SpendingPacePlot
          monthShort={monthShort}
          prevMonthShort={prevMonthShort}
          data={data}
        />
      </ChartContainer>
    </Panel>
  );
}
