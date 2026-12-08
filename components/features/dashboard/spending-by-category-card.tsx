"use client";

import Link from "next/link";
import { ArrowRight, PieChart as PieChartIcon } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { CategorySpendItem } from "@/lib/analytics/dashboard";
import { formatINR, formatINRCompact } from "@/lib/format/currency";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/fields";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { ChartContainer, ChartTooltipCard } from "./chart-shell";

interface ChartSlice {
  name: string;
  amount: number;
  percentage: number;
  fill: string;
  icon: string | null;
}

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

  const chartData: ChartSlice[] = items.map((item) => ({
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
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="64%"
                    outerRadius="90%"
                    paddingAngle={chartData.length > 1 ? 2.5 : 0}
                    cornerRadius={5}
                    stroke="none"
                  >
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const slice = payload[0].payload as ChartSlice;
                      return (
                        <ChartTooltipCard
                          title={slice.name}
                          rows={[
                            {
                              label: "Spent",
                              value: formatINR(slice.amount),
                              color: slice.fill,
                            },
                            {
                              label: "Share",
                              value: `${slice.percentage}%`,
                            },
                          ]}
                        />
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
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
