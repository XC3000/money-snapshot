"use client";

import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import { formatINR } from "@/lib/format/currency";
import type { PersonSpendSummary } from "@/lib/types/finance";
import { Panel } from "@/components/ui/fields";
import { PersonAvatar } from "@/components/features/people/person-avatar";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";

/** Ranks people by shared spend this month and shows what they owe you. */
export function TopPeopleCard({
  monthName,
  summaries,
  totalOutstanding,
}: {
  monthName: string;
  summaries: PersonSpendSummary[];
  /** All-time unsettled shares across everyone. */
  totalOutstanding: number;
}) {
  const { people } = useQuickAdd();
  const ranked = summaries
    .map((s) => ({ ...s, person: people.find((p) => p.id === s.person_id) }))
    .filter((s) => s.person)
    .sort((a, b) => b.shared_total - a.shared_total)
    .slice(0, 5);
  const max = ranked[0]?.shared_total ?? 0;

  return (
    <Panel
      title="Spent with most"
      className="rounded-3xl"
      action={
        <Link
          href="/people"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          People
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      }
    >
      <div className="flex flex-col gap-4">
        {totalOutstanding > 0 ? (
          <div
            className="flex items-center justify-between rounded-xl px-3 py-2"
            style={{
              background: "color-mix(in oklch, var(--income) 12%, transparent)",
            }}
          >
            <span className="text-sm text-muted-foreground">Owed to you</span>
            <span className="num font-heading font-semibold text-income tabular-nums">
              {formatINR(totalOutstanding)}
            </span>
          </div>
        ) : null}

        {ranked.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Users className="size-5" aria-hidden="true" />
            </span>
            <p className="max-w-xs text-sm text-muted-foreground">
              Tag people on {monthName} expenses to see who you spend with most.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {ranked.map((s) => (
              <li key={s.person_id}>
                <Link
                  href={`/people/${s.person_id}`}
                  className="press flex items-center gap-3 rounded-xl p-1 hover:bg-muted/60"
                >
                  <PersonAvatar
                    name={s.person!.name}
                    seed={s.person_id}
                    size="sm"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium">
                        {s.person!.name}
                      </span>
                      <span className="num shrink-0 text-sm font-semibold tabular-nums">
                        {formatINR(s.shared_total)}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${max > 0 ? Math.max(4, (s.shared_total / max) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {s.expense_count}{" "}
                      {s.expense_count === 1 ? "expense" : "expenses"} · their
                      share {formatINR(s.share_total)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
