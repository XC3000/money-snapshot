import { Inbox } from "lucide-react";
import { formatINR } from "@/lib/format/currency";
import type { SharedExpenseForMe } from "@/lib/types/finance";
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
  const totalPaid = rows
    .filter((r) => Boolean(r.settled_at))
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

      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className="flex flex-col gap-1 rounded-2xl p-4"
          style={{
            background: "color-mix(in oklch, var(--expense) 12%, transparent)",
          }}
        >
          <span className="text-sm text-muted-foreground">
            You owe (unsettled)
          </span>
          <span className="num font-heading text-2xl font-semibold text-expense tabular-nums">
            {formatINR(youOwe)}
          </span>
          {byOwner.size > 0 ? (
            <span className="text-xs text-muted-foreground">
              {[...byOwner.entries()]
                .map(([name, amt]) => `${name} ${formatINR(amt)}`)
                .join(" · ")}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              Not counted in your expenses until settled
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1 rounded-2xl bg-muted p-4">
          <span className="text-sm text-muted-foreground">
            Paid via settled shares
          </span>
          <span className="num font-heading text-2xl font-semibold text-foreground tabular-nums">
            {formatINR(totalPaid)}
          </span>
          <span className="text-xs text-muted-foreground">
            Marked settled by others · debited in your expenses
          </span>
        </div>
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
          {rows.map((r) => {
            const settledDay = r.settled_at
              ? new Date(r.settled_at).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : null;
            return (
              <li key={r.share_id} className="flex items-center gap-3 px-4 py-3">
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
                    ) : null}
                  </div>
                  <span className="truncate text-xs text-muted-foreground">
                    {r.settled_at
                      ? `Added by ${r.owner_name} · Marked settled ${settledDay} · Expense ${formatDay(r.occurred_on)} · total ${formatINR(r.total_amount)}`
                      : `Added by ${r.owner_name} · ${formatDay(r.occurred_on)} · total ${formatINR(r.total_amount)}`}
                  </span>
                </div>
                <div className="flex flex-col items-end">
                  <span className="num text-sm font-semibold text-expense tabular-nums">
                    {formatINR(r.share_amount)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {r.settled_at ? "Paid · Debited" : "Your share"}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
