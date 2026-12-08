import {
  Activity,
  CalendarClock,
  Flame,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { SpendVelocityMetrics } from "@/lib/analytics/dashboard";
import { formatINR, formatINRCompact } from "@/lib/format/currency";
import { cn } from "@/lib/utils";
import { Panel } from "@/components/ui/fields";

export function SpendVelocityCard({
  monthShort,
  prevMonthShort,
  dayOfMonth,
  daysInMonth,
  velocity,
}: {
  monthShort: string;
  prevMonthShort: string;
  dayOfMonth: number;
  daysInMonth: number;
  velocity: SpendVelocityMetrics;
}) {
  const hasPrevPace = velocity.prevMonthSameDaySpent > 0;
  const higherThanPrev = velocity.paceDeltaAmount > 0;
  const lowerThanPrev = velocity.paceDeltaAmount < 0;

  let badgeText = `Day ${dayOfMonth} of ${daysInMonth}`;
  if (hasPrevPace) {
    if (higherThanPrev) {
      badgeText = `+${formatINRCompact(velocity.paceDeltaAmount)} (${Math.abs(velocity.paceDeltaPct ?? 0)}%) vs ${prevMonthShort} pace`;
    } else if (lowerThanPrev) {
      badgeText = `${formatINRCompact(Math.abs(velocity.paceDeltaAmount))} (${Math.abs(velocity.paceDeltaPct ?? 0)}%) lower vs ${prevMonthShort}`;
    } else {
      badgeText = `On par with ${prevMonthShort} pace`;
    }
  }

  return (
    <Panel
      title="Expense pulse"
      className="rounded-3xl"
      action={
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
            hasPrevPace && higherThanPrev
              ? "bg-expense/12 text-expense"
              : hasPrevPace && lowerThanPrev
                ? "bg-income/12 text-income"
                : "bg-muted text-muted-foreground",
          )}
        >
          {hasPrevPace && higherThanPrev ? (
            <TrendingUp className="size-3.5" aria-hidden="true" />
          ) : hasPrevPace && lowerThanPrev ? (
            <TrendingDown className="size-3.5" aria-hidden="true" />
          ) : (
            <Activity className="size-3.5" aria-hidden="true" />
          )}
          {badgeText}
        </span>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex flex-col gap-1 rounded-2xl border border-border/80 bg-muted/35 p-3.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Flame className="size-3.5 text-expense" aria-hidden="true" />
            Today
          </span>
          <span className="font-heading text-lg font-semibold tabular-nums md:text-xl">
            {formatINR(velocity.todaySpent)}
          </span>
          <span className="text-xs text-muted-foreground">
            {velocity.todayCount === 0
              ? "No expenses logged today"
              : `${velocity.todayCount} ${velocity.todayCount === 1 ? "expense" : "expenses"}`}
          </span>
        </div>

        <div className="flex flex-col gap-1 rounded-2xl border border-border/80 bg-muted/35 p-3.5">
          <span className="text-xs font-medium text-muted-foreground">
            Last 7 days
          </span>
          <span className="font-heading text-lg font-semibold tabular-nums md:text-xl">
            {formatINR(velocity.last7DaysSpent)}
          </span>
          <span className="text-xs text-muted-foreground">
            Rolling 7-day outflow
          </span>
        </div>

        <div className="flex flex-col gap-1 rounded-2xl border border-border/80 bg-muted/35 p-3.5">
          <span className="text-xs font-medium text-muted-foreground">
            Daily average
          </span>
          <span className="font-heading text-lg font-semibold tabular-nums md:text-xl">
            {formatINR(velocity.dailyAvg)}
          </span>
          <span className="text-xs text-muted-foreground">
            Across {dayOfMonth} {dayOfMonth === 1 ? "day" : "days"} in {monthShort}
          </span>
        </div>

        <div className="flex flex-col gap-1 rounded-2xl border border-border/80 bg-muted/35 p-3.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <CalendarClock className="size-3.5 text-primary" aria-hidden="true" />
            Projected {monthShort}
          </span>
          <span className="font-heading text-lg font-semibold tabular-nums md:text-xl">
            {formatINR(velocity.projectedMonthSpend)}
          </span>
          <span className="text-xs text-muted-foreground">
            {velocity.prevMonthTotalSpent > 0
              ? `${prevMonthShort} total: ${formatINRCompact(velocity.prevMonthTotalSpent)}`
              : `At current daily pace`}
          </span>
        </div>
      </div>
    </Panel>
  );
}
