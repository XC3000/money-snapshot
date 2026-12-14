"use client";

import dynamic from "next/dynamic";
import type { DailySpendCell } from "@/lib/analytics/month";
import { formatINRCompact } from "@/lib/format/currency";
import { Panel } from "@/components/ui/fields";
import {
  ChartContainer,
  ChartPlotSkeleton,
} from "@/components/features/dashboard/chart-shell";

const DailySpendPlot = dynamic(
  () => import("./daily-spend-plot").then((m) => m.DailySpendPlot),
  { ssr: false, loading: ChartPlotSkeleton },
);

export function DailySpendChartCard({
  monthShort,
  cells,
  dailyAverage,
  selectedDay,
  onSelectDay,
}: {
  monthShort: string;
  cells: DailySpendCell[];
  dailyAverage: number;
  selectedDay: number;
  onSelectDay: (day: number) => void;
}) {
  return (
    <Panel
      title={
        <span className="flex flex-col gap-0.5">
          <span>Daily spend rhythm</span>
          <span className="font-sans text-xs font-normal text-muted-foreground">
            Tap any bar to inspect that day
          </span>
        </span>
      }
      className="rounded-3xl"
      action={
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground tabular-nums">
          Avg {formatINRCompact(dailyAverage)}/day
        </span>
      }
    >
      <ChartContainer heightClass="h-56">
        <DailySpendPlot
          monthShort={monthShort}
          cells={cells}
          dailyAverage={dailyAverage}
          selectedDay={selectedDay}
          onSelectDay={onSelectDay}
        />
      </ChartContainer>
    </Panel>
  );
}
