import { ArrowDownLeft, ArrowUpRight, Percent, PiggyBank } from "lucide-react";
import type { MonthAtAGlanceMetrics } from "@/lib/analytics/dashboard";
import { formatINR } from "@/lib/format/currency";
import { cn } from "@/lib/utils";
import { Panel } from "@/components/ui/fields";

export function MonthAtAGlanceCard({
  monthName,
  metrics,
}: {
  monthName: string;
  metrics: MonthAtAGlanceMetrics;
}) {
  const clampedRate = Math.min(100, Math.max(0, metrics.savingsRate));

  return (
    <Panel title={`${monthName} at a glance`} className="rounded-3xl">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex flex-col gap-2 rounded-2xl border border-income/15 bg-income/10 p-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ArrowDownLeft className="size-3.5 text-income" aria-hidden="true" />
            Income
          </span>
          <span className="font-heading text-xl font-semibold tabular-nums md:text-2xl">
            {formatINR(metrics.income)}
          </span>
        </div>

        <div className="flex flex-col gap-2 rounded-2xl border border-expense/15 bg-expense/10 p-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ArrowUpRight className="size-3.5 text-expense" aria-hidden="true" />
            Spent
          </span>
          <span className="font-heading text-xl font-semibold tabular-nums md:text-2xl">
            {formatINR(metrics.spent)}
          </span>
        </div>

        <div className="flex flex-col gap-2 rounded-2xl border border-chart-4/20 bg-chart-4/10 p-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <PiggyBank className="size-3.5 text-chart-4" aria-hidden="true" />
            Saved
          </span>
          <span
            className={cn(
              "font-heading text-xl font-semibold tabular-nums md:text-2xl",
              metrics.saved < 0 && "text-expense",
            )}
          >
            {formatINR(metrics.saved)}
          </span>
        </div>

        <div className="flex flex-col gap-2 rounded-2xl border border-gold/25 bg-gold/15 p-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Percent
              className="size-3.5 text-gold-foreground dark:text-gold"
              aria-hidden="true"
            />
            Savings rate
          </span>
          <div className="flex items-center gap-3">
            <span className="font-heading text-xl font-semibold tabular-nums md:text-2xl">
              {metrics.savingsRate}%
            </span>
            <div
              className="h-2 flex-1 overflow-hidden rounded-full bg-gold/25"
              role="progressbar"
              aria-valuenow={clampedRate}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Savings rate"
            >
              <div
                className="h-full rounded-full bg-gold transition-[width] duration-500"
                style={{ width: `${clampedRate}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}
