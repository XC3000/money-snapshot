"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Inbox } from "lucide-react";
import type { TransactionRecord } from "@/lib/types/finance";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/fields";
import {
  DailyLedgerCards,
  groupTransactionsByDay,
} from "@/components/features/transactions/daily-ledger-cards";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";

const MAX_RECENT_ITEMS = 8;

function sortRecent(list: TransactionRecord[]): TransactionRecord[] {
  return [...list]
    .sort(
      (a, b) =>
        b.occurred_on.localeCompare(a.occurred_on) ||
        b.created_at.localeCompare(a.created_at),
    )
    .slice(0, MAX_RECENT_ITEMS);
}

export function RecentTransactionsPanel({
  transactions,
  todayIso,
}: {
  transactions: TransactionRecord[];
  todayIso: string;
}) {
  const { openNew, subscribeTransactionEvents } = useQuickAdd();
  const [items, setItems] = useState<TransactionRecord[]>(transactions);
  const [recentCommitId, setRecentCommitId] = useState<string | null>(null);

  useEffect(() => {
    setItems(transactions);
  }, [transactions]);

  useEffect(() => {
    return subscribeTransactionEvents((event) => {
      if (event.type === "upsert_optimistic") {
        setItems((prev) => {
          const exists = prev.some((t) => t.id === event.transaction.id);
          if (exists) {
            return sortRecent(
              prev.map((t) =>
                t.id === event.transaction.id ? event.transaction : t,
              ),
            );
          }
          return sortRecent([event.transaction, ...prev]);
        });
      } else if (event.type === "commit") {
        setRecentCommitId(event.transaction.id);
        setItems((prev) => {
          const withoutTemp = prev.filter(
            (t) => t.id !== event.tempId && t.id !== event.transaction.id,
          );
          return sortRecent([event.transaction, ...withoutTemp]);
        });
      } else if (event.type === "rollback") {
        setItems((prev) => prev.filter((t) => t.id !== event.tempId));
      } else if (event.type === "delete") {
        setItems((prev) => prev.filter((t) => t.id !== event.transaction.id));
      } else if (event.type === "restore") {
        setItems((prev) => sortRecent([event.transaction, ...prev]));
      }
    });
  }, [subscribeTransactionEvents]);

  const groups = useMemo(() => groupTransactionsByDay(items), [items]);

  return (
    <Panel
      title="Recent transactions"
      className="rounded-3xl"
      action={
        <Link
          href="/transactions"
          prefetch={true}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          See all
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      }
    >
      {items.length === 0 ? (
        <EmptyState
          icon={<Inbox className="size-6" aria-hidden="true" />}
          title="No transactions yet"
          message="Record an expense, income, or transfer. Type a new category anytime and it will be saved automatically."
          ctaLabel="Add a transaction"
          onAction={() => openNew()}
        />
      ) : (
        <DailyLedgerCards
          groups={groups}
          todayIso={todayIso}
          showMonthInHeader
          showDelete
          recentCommitId={recentCommitId}
        />
      )}
    </Panel>
  );
}
