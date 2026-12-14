"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

const emptySubscribe = () => () => {};

/**
 * Delays Recharts ResponsiveContainer mount until client hydration so SSR
 * does not emit width/height -1 measurement warnings.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function ChartContainer({
  heightClass = "h-56",
  children,
}: {
  heightClass?: string;
  children: ReactNode;
}) {
  const isClient = useIsClient();

  if (!isClient) {
    return <Skeleton className={`w-full rounded-2xl ${heightClass}`} />;
  }

  return <div className={`w-full min-w-0 ${heightClass}`}>{children}</div>;
}

/**
 * Fallback for chart plots loaded with `next/dynamic`. Recharts is large, so
 * each plot lives in its own `*-plot.tsx` module that loads after the page is
 * usable; this fills the `ChartContainer` until it arrives.
 */
export function ChartPlotSkeleton() {
  return <Skeleton className="size-full rounded-2xl" />;
}

export function ChartTooltipCard({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; value: string; color?: string }>;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-popover px-3 py-2 text-xs text-popover-foreground inset-shadow-edge shadow-lg dark:shadow-black/40">
      <span className="font-medium text-foreground">{title}</span>
      <div className="flex flex-col gap-1">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-4"
          >
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              {row.color ? (
                <span
                  className="size-2 rounded-full"
                  style={{ background: row.color }}
                  aria-hidden="true"
                />
              ) : null}
              {row.label}
            </span>
            <span className="font-semibold text-foreground tabular-nums">
              {row.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
