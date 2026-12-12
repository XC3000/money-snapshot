import { Inbox } from "lucide-react";
import { formatINR } from "@/lib/format/currency";
import type { SharedExpenseForMe } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { PersonAvatar } from "./person-avatar";

function formatDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Read-only list of expenses other people tagged you on (matched by verified email). */
export function SharedWithMeView({ rows }: { rows: SharedExpenseForMe[] }) {
  const youOwe = rows
    .filter((r) => !r.settled_at)
    .reduce((sum, r) => sum + r.share_amount, 0);

  const byOwner = new Map<string, number>();
  rows
    .filter((r) => !r.settled_at)
    .forEach((r) =>
      byOwner.set(r.owner_name, (byOwner.get(r.owner_name) ?? 0) + r.share_amount),
    );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Expenses others tagged you on"
        title="Shared with me"
      />

      <div
        className="flex flex-col gap-1 rounded-2xl p-4"
        style={{
          background: "color-mix(in oklch, var(--expense) 12%, transparent)",
        }}
      >
        <span className="text-sm text-muted-foreground">You owe (unsettled)</span>
        <span className="num font-heading text-2xl font-semibold text-expense tabular-nums">
          {formatINR(youOwe)}
        </span>
        {byOwner.size > 0 ? (
          <span className="text-xs text-muted-foreground">
            {[...byOwner.entries()]
              .map(([name, amt]) => `${name} ${formatINR(amt)}`)
              .join(" · ")}
          </span>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <Inbox className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="font-heading font-semibold">Nothing shared yet</p>
          <p className="max-w-xs text-sm text-muted-foreground">
            When someone tags you on an expense using your verified email,
            it shows up here.
          </p>
        </div>
      ) : (
        <ul className="stagger flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {rows.map((r) => (
            <li key={r.share_id} className="flex items-center gap-3 px-4 py-3">
              <PersonAvatar name={r.owner_name} size="sm" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">
                  {r.title || r.category_name || "Expense"}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {r.owner_name} · {formatDay(r.occurred_on)} · total{" "}
                  {formatINR(r.total_amount)}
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
                <span className="text-xs text-muted-foreground">
                  {r.settled_at ? "Settled" : "Your share"}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
