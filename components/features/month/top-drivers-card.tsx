"use client";

import { useState } from "react";
import { Repeat, Sparkles } from "lucide-react";
import type { FrequentSpendItem } from "@/lib/analytics/month";
import { formatINR } from "@/lib/format/currency";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import { Panel, Segmented } from "@/components/ui/fields";
import { TransactionListRow } from "@/components/features/transactions/transaction-list-row";

type DriverTab = "largest" | "frequent";

export function TopDriversCard({
  topExpenses,
  frequentNotes,
  categories,
}: {
  topExpenses: TransactionRecord[];
  frequentNotes: FrequentSpendItem[];
  categories: CategoryRecord[];
}) {
  const [tab, setTab] = useState<DriverTab>("largest");

  return (
    <Panel
      title="Top spend drivers"
      className="rounded-3xl"
      action={
        <Segmented<DriverTab>
          label="Top spend driver view"
          value={tab}
          onChange={setTab}
          className="w-full sm:w-44"
          options={[
            { value: "largest", label: "Largest" },
            { value: "frequent", label: "Frequent" },
          ]}
        />
      }
    >
      {tab === "largest" ? (
        topExpenses.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-border/80 bg-muted/25 px-4 py-5 text-sm text-muted-foreground">
            <Sparkles className="size-4 shrink-0" aria-hidden="true" />
            No expenses recorded this month yet.
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {topExpenses.map((tx) => (
              <TransactionListRow key={tx.id} tx={tx} showDate />
            ))}
          </ul>
        )
      ) : frequentNotes.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-border/80 bg-muted/25 px-4 py-5 text-sm text-muted-foreground">
          <Repeat className="size-4 shrink-0" aria-hidden="true" />
          No repeated descriptions yet this month.
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {frequentNotes.map((item) => {
            const catIdx = categories.findIndex(
              (c) => c.id === item.categoryId,
            );
            const cat = catIdx >= 0 ? categories[catIdx] : undefined;
            const Icon = getCategoryIcon(cat?.icon);
            const color = resolveCategoryColor(
              cat?.color,
              cat?.icon,
              Math.max(0, catIdx),
            );

            return (
              <li
                key={item.key}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      background: `color-mix(in oklch, ${color} 22%, transparent)`,
                      color,
                    }}
                    aria-hidden="true"
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium text-foreground">
                      {item.label}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {item.count}× this month
                      {cat ? ` · ${cat.name}` : ""}
                    </span>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                  {formatINR(item.totalAmount)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
