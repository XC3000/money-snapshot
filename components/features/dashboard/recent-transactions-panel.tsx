"use client";

import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";
import type { TransactionRecord } from "@/lib/types/finance";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/fields";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { TransactionListRow } from "@/components/features/transactions/transaction-list-row";

export function RecentTransactionsPanel({
  transactions,
}: {
  transactions: TransactionRecord[];
}) {
  const { openNew } = useQuickAdd();

  return (
    <Panel
      title="Recent transactions"
      className="rounded-3xl"
      action={
        <Link
          href="/transactions"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          See all
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      }
    >
      {transactions.length === 0 ? (
        <EmptyState
          icon={<Inbox className="size-6" aria-hidden="true" />}
          title="No transactions yet"
          message="Record an expense, income, or transfer. Type a new category anytime and it will be saved automatically."
          ctaLabel="Add a transaction"
          onAction={() => openNew()}
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {transactions.map((tx) => (
            <TransactionListRow key={tx.id} tx={tx} showDate />
          ))}
        </ul>
      )}
    </Panel>
  );
}
