import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Layers } from "lucide-react";
import type { WhereItWentItem } from "@/lib/analytics/month";
import { formatINR } from "@/lib/format/currency";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import { cn } from "@/lib/utils";
import { Panel } from "@/components/ui/fields";

export function WhereItWentCard({
  totalSpent,
  items,
  monthStartISO,
  monthEndISO,
  prevMonthShort,
}: {
  totalSpent: number;
  items: WhereItWentItem[];
  monthStartISO: string;
  monthEndISO: string;
  prevMonthShort: string;
}) {
  return (
    <Panel
      title="Where it went"
      className="rounded-3xl"
      action={
        <span className="font-heading text-base font-semibold tabular-nums">
          {formatINR(totalSpent)}
        </span>
      }
    >
      {items.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-border/80 bg-muted/25 px-4 py-5 text-sm text-muted-foreground">
          <Layers className="size-4 shrink-0" aria-hidden="true" />
          No category spending recorded for this month yet.
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((item) => {
            const color = resolveCategoryColor(
              item.color,
              item.icon,
              item.paletteIndex,
            );
            const Icon = getCategoryIcon(item.icon);
            const hasDelta =
              item.momDeltaPct !== null && item.momDeltaPct !== 0;
            const isLower = (item.momDeltaPct ?? 0) < 0;
            const barWidth = Math.max(3, Math.min(100, item.sharePct));
            const href =
              item.categoryId === "__uncategorised__"
                ? `/transactions?type=expense&from=${monthStartISO}&to=${monthEndISO}`
                : `/transactions?type=expense&category=${item.categoryId}&from=${monthStartISO}&to=${monthEndISO}`;

            return (
              <li key={item.categoryId}>
                <Link
                  href={href}
                  className="group flex flex-col gap-2 rounded-xl py-1 transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex size-6 shrink-0 items-center justify-center rounded-lg"
                        style={{
                          background: `color-mix(in oklch, ${color} 18%, transparent)`,
                          color,
                        }}
                        aria-hidden="true"
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <span className="truncate font-medium text-foreground group-hover:underline">
                        {item.name}
                      </span>
                    </span>

                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {item.sharePct}%
                      </span>

                      {hasDelta ? (
                        <span
                          title={`Compared to ${prevMonthShort}: ${formatINR(item.prevAmount)}`}
                          className={cn(
                            "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                            isLower
                              ? "bg-income/12 text-income"
                              : "bg-expense/12 text-expense",
                          )}
                        >
                          {isLower ? (
                            <ArrowDownRight
                              className="size-3"
                              aria-hidden="true"
                            />
                          ) : (
                            <ArrowUpRight
                              className="size-3"
                              aria-hidden="true"
                            />
                          )}
                          {Math.abs(item.momDeltaPct ?? 0)}%
                        </span>
                      ) : null}

                      <span className="min-w-[4.5rem] text-right font-semibold text-foreground tabular-nums">
                        {formatINR(item.amount)}
                      </span>
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted/70">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{
                        width: `${barWidth}%`,
                        background: color,
                      }}
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
