import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";
import { formatINR } from "@/lib/format/currency";
import type { SharedExpenseForMe } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { PersonAvatar } from "./person-avatar";

/**
 * Compact, read-only "tagged by others" panel for the tagged person's
 * Transactions page and dashboard. Never feeds into their own totals.
 */
export function SharedWithMePanel({
  rows,
  title = "Tagged by others",
  limit,
  className,
}: {
  rows: SharedExpenseForMe[];
  title?: string;
  limit?: number;
  className?: string;
}) {
  if (rows.length === 0) return null;

  const youOwe = rows
    .filter((r) => !r.settled_at)
    .reduce((sum, r) => sum + r.share_amount, 0);
  const visible = limit ? rows.slice(0, limit) : rows;

  return (
    <section
      aria-label={title}
      className={cn(
        "flex flex-col gap-3 rounded-3xl border border-border bg-card p-4",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Inbox className="size-4" aria-hidden="true" />
          </span>
          <div className="flex flex-col">
            <h2 className="font-heading text-sm font-semibold">{title}</h2>
            <span className="text-xs text-muted-foreground">
              Not counted in your totals
            </span>
          </div>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-xs text-muted-foreground">You owe</span>
          <span
            className={cn(
              "num text-sm font-semibold tabular-nums",
              youOwe > 0 ? "text-expense" : "text-muted-foreground",
            )}
          >
            {formatINR(youOwe)}
          </span>
        </div>
      </div>

      <ul className="flex flex-col divide-y divide-border">
        {visible.map((r) => (
          <li key={r.share_id} className="flex items-center gap-3 py-2">
            <PersonAvatar name={r.owner_name} size="sm" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">
                {r.title || r.category_name || "Expense"}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {r.owner_name} ·{" "}
                {new Date(`${r.occurred_on}T00:00:00`).toLocaleDateString(
                  "en-IN",
                  { day: "numeric", month: "short" },
                )}{" "}
                · total {formatINR(r.total_amount)}
              </span>
            </div>
            <div className="flex flex-col items-end">
              <span
                className={cn(
                  "num text-sm font-semibold tabular-nums",
                  r.settled_at
                    ? "text-muted-foreground line-through"
                    : "text-expense",
                )}
              >
                {formatINR(r.share_amount)}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {r.settled_at ? "Settled" : "Your share"}
              </span>
            </div>
          </li>
        ))}
      </ul>

      {limit && rows.length > limit ? (
        <Link
          href="/shared"
          className="inline-flex w-fit items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          See all {rows.length}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      ) : null}
    </section>
  );
}
