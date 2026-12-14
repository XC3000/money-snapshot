"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatINR } from "@/lib/format/currency";
import { ChartTooltipCard } from "./chart-shell";

export interface CategoryChartSlice {
  name: string;
  amount: number;
  percentage: number;
  fill: string;
  icon: string | null;
}

export function SpendingByCategoryPlot({
  data,
}: {
  data: CategoryChartSlice[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <PieChart>
        <Pie
          data={data}
          dataKey="amount"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius="64%"
          outerRadius="90%"
          paddingAngle={data.length > 1 ? 2.5 : 0}
          cornerRadius={5}
          stroke="none"
        >
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.fill} />
          ))}
        </Pie>
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const slice = payload[0].payload as CategoryChartSlice;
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
  );
}
