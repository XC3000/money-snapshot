"use client";

import dynamic from "next/dynamic";
import type { MonthlyCashflowPoint } from "@/lib/analytics/dashboard";
import { Panel } from "@/components/ui/fields";
import { ChartContainer, ChartPlotSkeleton } from "./chart-shell";

const IncomeVsExpensePlot = dynamic(
  () => import("./income-vs-expense-plot").then((m) => m.IncomeVsExpensePlot),
  { ssr: false, loading: ChartPlotSkeleton },
);

export function IncomeVsExpenseCard({
  data,
}: {
  data: MonthlyCashflowPoint[];
}) {
  return (
    <Panel
      title={
        <span className="flex flex-col gap-0.5">
          <span>Income vs expense</span>
          <span className="font-sans text-xs font-normal text-muted-foreground">
            Last 6 months
          </span>
        </span>
      }
      className="rounded-3xl"
      action={
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full bg-income"
              aria-hidden="true"
            />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full bg-expense"
              aria-hidden="true"
            />
            Expense
          </span>
        </div>
      }
    >
      <ChartContainer heightClass="h-60">
        <IncomeVsExpensePlot data={data} />
      </ChartContainer>
    </Panel>
  );
}
