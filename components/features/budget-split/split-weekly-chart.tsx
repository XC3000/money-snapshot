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
import { Panel } from "@/components/ui/fields";
import {
  ChartContainer,
  ChartTooltipCard,
} from "@/components/features/dashboard/chart-shell";

export function SplitWeeklyChart({
  data,
  monthShort,
}: {
  data: WeeklySplitPoint[];
  monthShort: string;
}) {
  const hasAnySpend = data.some((d) => d.total > 0);

  return (
    <Panel
      title={
        <span className="flex flex-col gap-0.5">
          <span>Weekly 50/30/20 rhythm</span>
          <span className="font-sans text-xs font-normal text-muted-foreground">
            Weeks 1–5 in {monthShort} across Needs, Wants, and Savings entries
          </span>
        </span>
      }
      className="rounded-3xl"
      action={
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-muted-foreground">
          {SPLIT_BUCKET_ORDER.map((bucket) => {
            const meta = SPLIT_BUCKET_META[bucket];
            return (
              <span key={bucket} className="inline-flex items-center gap-1">
                <span
                  className="size-2 rounded-full"
                  style={{ background: meta.cssVar }}
                  aria-hidden="true"
                />
                {meta.label}
              </span>
            );
          })}
        </div>
      }
    >
      {!hasAnySpend ? (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-border bg-muted/25 px-4 text-center text-sm text-muted-foreground">
          No expense transactions recorded for {monthShort} yet.
        </div>
      ) : (
        <ChartContainer heightClass="h-60">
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
        </ChartContainer>
      )}
    </Panel>
  );
}
