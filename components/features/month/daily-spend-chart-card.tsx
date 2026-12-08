"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailySpendCell } from "@/lib/analytics/month";
import { formatINR, formatINRCompact } from "@/lib/format/currency";
import { Panel } from "@/components/ui/fields";
import {
  ChartContainer,
  ChartTooltipCard,
} from "@/components/features/dashboard/chart-shell";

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
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={cells}
            margin={{ top: 8, right: 6, left: -14, bottom: 0 }}
          >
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
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={54}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickFormatter={(value: number) => formatINRCompact(value)}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.4 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const cell = payload[0].payload as DailySpendCell;
                return (
                  <ChartTooltipCard
                    title={`${cell.day} ${monthShort}`}
                    rows={[
                      {
                        label: "Spent",
                        value: formatINR(cell.spent),
                        color: "var(--expense)",
                      },
                      {
                        label: "Daily avg",
                        value: formatINR(dailyAverage),
                      },
                    ]}
                  />
                );
              }}
            />
            {dailyAverage > 0 ? (
              <ReferenceLine
                y={dailyAverage}
                stroke="var(--muted-foreground)"
                strokeDasharray="4 4"
                strokeOpacity={0.7}
              />
            ) : null}
            <Bar
              dataKey="spent"
              radius={[4, 4, 0, 0]}
              maxBarSize={18}
              cursor="pointer"
            >
              {cells.map((cell) => (
                <Cell
                  key={cell.day}
                  fill="var(--expense)"
                  fillOpacity={cell.day === selectedDay ? 1 : 0.35}
                  onClick={() => onSelectDay(cell.day)}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartContainer>
    </Panel>
  );
}
