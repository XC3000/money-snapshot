"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MonthlyCashflowPoint } from "@/lib/analytics/dashboard";
import { formatINR, formatINRCompact } from "@/lib/format/currency";
import { ChartTooltipCard } from "./chart-shell";

export function IncomeVsExpensePlot({ data }: { data: MonthlyCashflowPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart
        data={data}
        margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
        barGap={5}
      >
        <CartesianGrid
          stroke="var(--border)"
          strokeDasharray="3 3"
          vertical={false}
        />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={56}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          tickFormatter={(value: number) => formatINRCompact(value)}
        />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.45 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const point = payload[0].payload as MonthlyCashflowPoint;
            const net = point.income - point.expense;
            return (
              <ChartTooltipCard
                title={point.label}
                rows={[
                  {
                    label: "Income",
                    value: formatINR(point.income),
                    color: "var(--income)",
                  },
                  {
                    label: "Expense",
                    value: formatINR(point.expense),
                    color: "var(--expense)",
                  },
                  {
                    label: "Net saved",
                    value: formatINR(net),
                  },
                ]}
              />
            );
          }}
        />
        <Bar
          dataKey="income"
          fill="var(--income)"
          radius={[6, 6, 0, 0]}
          maxBarSize={28}
        />
        <Bar
          dataKey="expense"
          fill="var(--expense)"
          radius={[6, 6, 0, 0]}
          maxBarSize={28}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
