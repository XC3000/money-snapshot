"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SpendingPacePoint } from "@/lib/analytics/dashboard";
import { formatINR, formatINRCompact } from "@/lib/format/currency";
import { Panel } from "@/components/ui/fields";
import { ChartContainer, ChartTooltipCard } from "./chart-shell";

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
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart
            data={data}
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
          >
            <defs>
              <linearGradient id="paceExpenseFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--expense)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--expense)" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid
              stroke="var(--border)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="day"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              ticks={[1, 6, 11, 16, 21, 26, 30]}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={56}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickFormatter={(value: number) => formatINRCompact(value)}
            />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const point = payload[0].payload as SpendingPacePoint;
                const rows: Array<{
                  label: string;
                  value: string;
                  color?: string;
                }> = [];
                if (point.current !== null) {
                  rows.push({
                    label: monthShort,
                    value: formatINR(point.current),
                    color: "var(--expense)",
                  });
                }
                rows.push({
                  label: prevMonthShort,
                  value: formatINR(point.previous),
                  color: "var(--muted-foreground)",
                });
                return <ChartTooltipCard title={`Day ${label}`} rows={rows} />;
              }}
            />
            <Area
              type="monotone"
              dataKey="previous"
              stroke="var(--muted-foreground)"
              strokeOpacity={0.65}
              strokeWidth={1.75}
              strokeDasharray="4 4"
              fill="transparent"
              dot={false}
              activeDot={{ r: 3.5, fill: "var(--muted-foreground)" }}
            />
            <Area
              type="monotone"
              dataKey="current"
              stroke="var(--expense)"
              strokeWidth={2.25}
              fill="url(#paceExpenseFill)"
              connectNulls={false}
              dot={false}
              activeDot={{ r: 4, fill: "var(--expense)" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </ChartContainer>
    </Panel>
  );
}
