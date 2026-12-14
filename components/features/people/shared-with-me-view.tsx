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

function formatTimestamp(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Read-only list of expenses other people tagged you on (matched by verified email). */
export function SharedWithMeView({ rows }: { rows: SharedExpenseForMe[] }) {
  const youOwe = rows.reduce((sum, r) => {
    const net = Math.max(0, r.share_amount - (r.returned_amount ?? 0));
    const paid = r.settled_amount ?? (r.settled_at ? net : 0);
    return sum + Math.max(0, net - paid);
  }, 0);
  const totalPaid = rows.reduce((sum, r) => {
    const net = Math.max(0, r.share_amount - (r.returned_amount ?? 0));
    const paid = r.settled_amount ?? (r.settled_at ? net : 0);
    return sum + paid;
  }, 0);

  const byOwner = new Map<string, number>();
  rows.forEach((r) => {
    const net = Math.max(0, r.share_amount - (r.returned_amount ?? 0));
    const paid = r.settled_amount ?? (r.settled_at ? net : 0);
    const rem = Math.max(0, net - paid);
    if (rem > 0) {
      byOwner.set(r.owner_name, (byOwner.get(r.owner_name) ?? 0) + rem);
    }
  });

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
            const returned = r.returned_amount ?? 0;
            const netShare = Math.max(0, r.share_amount - returned);
            const paid = r.settled_amount ?? (r.settled_at ? netShare : 0);
            const remaining = Math.max(0, netShare - paid);
            const events = r.events ?? [];
            const settledDay = r.settled_at
              ? new Date(r.settled_at).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : null;
            return (
              <li key={r.share_id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center gap-3">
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
                        ? `Added by ${r.owner_name} · Marked settled ${settledDay} · Expense ${formatDay(r.occurred_on)} · total ${formatINR(r.total_amount)}`
                        : `Added by ${r.owner_name} · ${formatDay(r.occurred_on)} · total ${formatINR(r.total_amount)}`}
                    </span>
                    {returned > 0 || paid > 0 ? (
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Share {formatINR(r.share_amount)}
                        {returned > 0 ? ` − ${formatINR(returned)} return` : ""}
                        {paid > 0 ? ` − ${formatINR(paid)} paid` : ""}
                        {remaining > 0 ? ` = ${formatINR(remaining)} due` : ""}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="num text-sm font-semibold text-expense tabular-nums">
                      {formatINR(r.settled_at ? paid : remaining)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {r.settled_at ? "Paid · Debited" : "Your share"}
                    </span>
                  </div>
                </div>
                {events.length > 0 ? (
                  <ul className="ml-11 flex flex-col gap-1 rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground tabular-nums">
                    {events.map((ev) => (
                      <li
                        key={ev.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          {ev.kind === "return" ? "Return" : "Paid"} ·{" "}
                          {formatTimestamp(ev.occurred_at)}
                          {ev.note ? ` · ${ev.note}` : ""}
                        </span>
                        <span className="shrink-0 font-medium text-foreground">
                          −{formatINR(ev.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
