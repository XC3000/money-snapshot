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

  const youOwe = rows.reduce((sum, r) => {
    const net = Math.max(0, r.share_amount - (r.returned_amount ?? 0));
    const paid = r.settled_amount ?? (r.settled_at ? net : 0);
    return sum + Math.max(0, net - paid);
  }, 0);
  const settledCount = rows.filter((r) => Boolean(r.settled_at)).length;
  const unsettledCount = rows.length - settledCount;
  const helperText =
    settledCount > 0 && unsettledCount > 0
      ? "Unsettled aren't in totals · Settled are debited as paid"
      : settledCount > 0
        ? "Settled shares are debited in your expenses"
        : "Not counted in your totals until settled";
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
              {helperText}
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
        {visible.map((r) => {
          const returned = r.returned_amount ?? 0;
          const netShare = Math.max(0, r.share_amount - returned);
          const paid = r.settled_amount ?? (r.settled_at ? netShare : 0);
          const remaining = Math.max(0, netShare - paid);
          const settledDate = r.settled_at
            ? new Date(r.settled_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
              })
            : null;
          const origDate = new Date(`${r.occurred_on}T00:00:00`).toLocaleDateString(
            "en-IN",
            { day: "numeric", month: "short" },
          );
          return (
            <li key={r.share_id} className="flex items-center gap-3 py-2">
              <PersonAvatar name={r.owner_name} size="sm" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-sm font-medium">
                    {r.title || r.category_name || "Expense"}
                  </span>
                  {r.settled_at ? (
                    <span className="shrink-0 rounded-full bg-expense/12 px-2 py-0.5 text-[10px] font-semibold text-expense">
                      Settled by {r.owner_name}
                    </span>
                  ) : paid > 0 && remaining > 0 ? (
                    <span className="shrink-0 rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      Partial
                    </span>
                  ) : null}
                </div>
                <span className="truncate text-xs text-muted-foreground tabular-nums">
                  {r.settled_at
                    ? `Added by ${r.owner_name} · Paid ${settledDate} · Expense ${origDate} (total ${formatINR(r.total_amount)})`
                    : `Added by ${r.owner_name} · ${origDate} · total ${formatINR(r.total_amount)}`}
                  {returned > 0 ? ` · −${formatINR(returned)} ret` : ""}
                  {paid > 0 && !r.settled_at ? ` · ${formatINR(paid)} paid` : ""}
                </span>
              </div>
              <div className="flex flex-col items-end">
                <span className="num text-sm font-semibold text-expense tabular-nums">
                  {formatINR(r.settled_at ? paid : remaining)}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {r.settled_at ? "Paid · Debited" : "Your share"}
                </span>
              </div>
            </li>
          );
        })}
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
