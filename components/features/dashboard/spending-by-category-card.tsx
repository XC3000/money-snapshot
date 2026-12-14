"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, PieChart as PieChartIcon } from "lucide-react";
import type { CategorySpendItem } from "@/lib/analytics/dashboard";
import { formatINRCompact } from "@/lib/format/currency";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/fields";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { ChartContainer, ChartPlotSkeleton } from "./chart-shell";
import type { CategoryChartSlice } from "./spending-by-category-plot";

const SpendingByCategoryPlot = dynamic(
  () => import("./spending-by-category-plot").then((m) => m.SpendingByCategoryPlot),
  { ssr: false, loading: ChartPlotSkeleton },
);

export function SpendingByCategoryCard({
  monthName,
  totalSpent,
  items,
}: {
  monthName: string;
  totalSpent: number;
  items: CategorySpendItem[];
}) {
  const { openQuickExpense } = useQuickAdd();

  const chartData: CategoryChartSlice[] = items.map((item) => ({
    name: item.name,
    amount: item.amount,
    percentage: item.percentage,
    fill: resolveCategoryColor(item.color, item.icon, item.paletteIndex),
    icon: item.icon,
  }));

  return (
    <Panel
      title="Spending by category"
      className="rounded-3xl"
      action={
        items.length > 0 ? (
          <Link
            href="/transactions?type=expense"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Expenses
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null
      }
    >
      {items.length === 0 ? (
        <EmptyState
          icon={<PieChartIcon className="size-5" aria-hidden="true" />}
          title={`No ${monthName} expenses yet`}
          message="Log an expense to see how your spending breaks down across categories."
          ctaLabel="Quick add expense"
          onAction={() => openQuickExpense()}
        />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="relative mx-auto w-full max-w-[240px]">
            <ChartContainer heightClass="h-52">
              <SpendingByCategoryPlot data={chartData} />
            </ChartContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-muted-foreground">Total spent</span>
              <span className="font-heading text-lg font-semibold tabular-nums">
                {formatINRCompact(totalSpent)}
              </span>
            </div>
          </div>

          <ul className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {chartData.slice(0, 6).map((slice) => {
              const Icon = getCategoryIcon(slice.icon);
              return (
                <li
                  key={slice.name}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon
                      className="size-3.5 shrink-0"
                      style={{ color: slice.fill }}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium text-foreground">
                      {slice.name}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium text-muted-foreground tabular-nums">
                    {formatINRCompact(slice.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}
