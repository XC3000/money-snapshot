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
import {
  SPLIT_BUCKET_META,
  SPLIT_BUCKET_ORDER,
} from "@/lib/analytics/budget-split";
import { formatINR, formatINRCompact } from "@/lib/format/currency";
import type { WeeklySplitPoint } from "@/lib/types/budget-split";
import { ChartTooltipCard } from "@/components/features/dashboard/chart-shell";

export function SplitWeeklyPlot({ data }: { data: WeeklySplitPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart
        data={data}
        margin={{ top: 8, right: 6, left: -12, bottom: 0 }}
      >
        <CartesianGrid
          stroke="var(--border)"
          strokeDasharray="3 3"
          vertical={false}
        />
        <XAxis
          dataKey="weekLabel"
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={54}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          tickFormatter={(value: number) => formatINRCompact(value)}
        />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.35 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const point = payload[0].payload as WeeklySplitPoint;
            return (
              <ChartTooltipCard
                title={`${point.weekLabel} · ${point.dayRangeLabel}`}
                rows={[
                  ...SPLIT_BUCKET_ORDER.map((bucket) => ({
                    label: SPLIT_BUCKET_META[bucket].label,
                    value: formatINR(point[bucket]),
                    color: SPLIT_BUCKET_META[bucket].cssVar,
                  })),
                  {
                    label: "Total",
                    value: formatINR(point.total),
                  },
                ]}
              />
            );
          }}
        />
        {SPLIT_BUCKET_ORDER.map((bucket, idx) => (
          <Bar
            key={bucket}
            dataKey={bucket}
            stackId="split"
            fill={SPLIT_BUCKET_META[bucket].cssVar}
            radius={
              idx === SPLIT_BUCKET_ORDER.length - 1
                ? [5, 5, 0, 0]
                : [0, 0, 0, 0]
            }
            maxBarSize={44}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
