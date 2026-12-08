"use client";

import { useRef, type TouchEvent } from "react";
import type { DailySpendCell } from "@/lib/analytics/month";
import { formatINRCompact } from "@/lib/format/currency";
import { cn } from "@/lib/utils";
import { Panel } from "@/components/ui/fields";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const TIER_MIX_PCT: Record<DailySpendCell["intensityTier"], number> = {
  0: 0,
  1: 16,
  2: 30,
  3: 52,
  4: 78,
};

function tierStyle(tier: DailySpendCell["intensityTier"]) {
  const pct = TIER_MIX_PCT[tier];
  if (pct === 0) return undefined;
  return {
    backgroundColor: `color-mix(in oklch, var(--expense) ${pct}%, transparent)`,
  };
}

export function DailySpendingCalendar({
  cells,
  firstWeekdayOffset,
  selectedDay,
  todayIso,
  disabled = false,
  onSelectDay,
  onPrevMonth,
  onNextMonth,
}: {
  cells: DailySpendCell[];
  firstWeekdayOffset: number;
  selectedDay: number;
  todayIso: string;
  disabled?: boolean;
  onSelectDay: (day: number) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}) {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  function handleTouchStart(e: TouchEvent<HTMLDivElement>) {
    if (disabled) return;
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(e: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (disabled) return;
    const touch = e.changedTouches[0];
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) {
        onNextMonth();
      } else {
        onPrevMonth();
      }
    }
  }

  const leadingBlanks = Array.from({ length: firstWeekdayOffset });

  return (
    <Panel
      title="Daily spending"
      className="h-full rounded-3xl"
      action={
        <div
          className="flex items-center gap-1.5 text-xs text-muted-foreground"
          aria-label="Spending intensity scale from less to more"
        >
          <span>Less</span>
          <div className="flex items-center gap-1">
            {([0, 1, 2, 3, 4] as const).map((tier) => (
              <span
                key={tier}
                className={cn(
                  "size-3 rounded-xs border",
                  tier === 0
                    ? "border-dashed border-border bg-transparent"
                    : "border-transparent",
                )}
                style={tierStyle(tier)}
                aria-hidden="true"
              />
            ))}
          </div>
          <span>More</span>
        </div>
      }
    >
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex flex-col gap-2.5 select-none"
      >
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted-foreground sm:gap-2">
          {WEEKDAYS.map((dayName) => (
            <div key={dayName} className="py-1">
              {dayName}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {leadingBlanks.map((_, idx) => (
            <div key={`blank-${idx}`} aria-hidden="true" />
          ))}

          {cells.map((cell) => {
            const isSelected = cell.day === selectedDay;
            const isToday = cell.dateIso === todayIso;
            const hasSpend = cell.spent > 0;

            return (
              <button
                key={cell.day}
                type="button"
                disabled={disabled}
                onClick={() => onSelectDay(cell.day)}
                aria-pressed={isSelected}
                aria-label={`${cell.dateIso}${hasSpend ? `, ${formatINRCompact(cell.spent)} spent` : ", no spending"}`}
                style={tierStyle(cell.intensityTier)}
                className={cn(
                  "press flex min-h-14 flex-col justify-between rounded-xl border p-1 text-left transition-shadow focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed sm:min-h-16 sm:rounded-2xl sm:p-2",
                  hasSpend
                    ? "border-transparent"
                    : "border-dashed border-border/75 hover:border-border",
                  isSelected &&
                    "border-solid border-foreground ring-1 ring-foreground",
                )}
              >
                <span className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      "text-xs font-semibold tabular-nums",
                      isToday ? "text-primary" : "text-foreground",
                    )}
                  >
                    {cell.day}
                  </span>
                  {cell.income > 0 ? (
                    <span
                      className="size-1.5 rounded-full bg-income"
                      title="Income on this day"
                      aria-hidden="true"
                    />
                  ) : null}
                </span>

                {hasSpend ? (
                  <span className="truncate font-mono text-[9.5px] font-semibold tracking-tight text-foreground tabular-nums sm:text-[11px] sm:tracking-normal">
                    {formatINRCompact(cell.spent)}
                  </span>
                ) : (
                  <span className="h-3.5" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        <p className="pt-1 text-xs text-muted-foreground lg:hidden">
          Swipe left or right to change month, or tap any day to inspect transactions.
        </p>
      </div>
    </Panel>
  );
}
