"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeftRight, Trash2 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatINR } from "@/lib/format/currency";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import { VAULT_REDUCED_TRANSITION } from "@/lib/motion";
import type { TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { useQuickAdd } from "./quick-add-provider";
import { TransactionTagPopoverBody } from "./transaction-tag-popover";

export function TransactionListRow({
  tx,
  showDate = false,
  showDelete = false,
  isNew = false,
}: {
  tx: TransactionRecord;
  showDate?: boolean;
  showDelete?: boolean;
  isNew?: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [tagPopoverOpen, setTagPopoverOpen] = useState(false);
  const { categories, accounts, openEdit, requestDeleteTransaction } =
    useQuickAdd();

  const categoryIndex = categories.findIndex((c) => c.id === tx.category_id);
  const category = categoryIndex >= 0 ? categories[categoryIndex] : undefined;
  const account = accounts.find((a) => a.id === tx.account_id);
  const toAccount = accounts.find((a) => a.id === tx.transfer_account_id);

  const Icon =
    tx.kind === "transfer"
      ? ArrowLeftRight
      : getCategoryIcon(category?.icon);
  const color =
    tx.kind === "transfer"
      ? "var(--chart-4)"
      : resolveCategoryColor(category?.color, category?.icon, Math.max(0, categoryIndex));

  const title = tx.title || category?.name || "Transfer";
  const subtitle =
    tx.kind === "transfer"
      ? `${account?.name ?? "Account"} → ${toAccount?.name ?? "Account"}`
      : `${category?.name ?? "Uncategorised"} · ${account?.name ?? ""}`;
  const dateLabel = new Date(`${tx.occurred_on}T00:00:00`).toLocaleDateString(
    "en-IN",
    { day: "numeric", month: "short" },
  );

  function handleDelete() {
    requestDeleteTransaction(tx);
  }

  const rowDetails = (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-foreground">
          {title}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {showDate ? `${dateLabel} · ` : ""}
          {subtitle}
        </span>
      </span>
      <motion.span
        initial={
          isNew && !prefersReducedMotion ? { color: "var(--gold)" } : false
        }
        animate={
          isNew && !prefersReducedMotion
            ? {
                color:
                  tx.kind === "income"
                    ? "var(--income)"
                    : tx.kind === "transfer"
                      ? "var(--muted-foreground)"
                      : "var(--foreground)",
              }
            : undefined
        }
        transition={{ duration: 0.3 }}
        className={cn(
          "shrink-0 text-sm font-semibold tabular-nums",
          tx.kind === "income" && "text-income",
          tx.kind === "expense" && "text-foreground",
          tx.kind === "transfer" && "text-muted-foreground",
        )}
      >
        {tx.kind === "income" ? "+" : tx.kind === "expense" ? "−" : ""}
        {formatINR(tx.amount)}
      </motion.span>
    </>
  );

  return (
    <motion.li
      layout={!prefersReducedMotion}
      initial={
        isNew
          ? prefersReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, y: -12 }
          : false
      }
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, height: 0, overflow: "hidden" }
      }
      transition={VAULT_REDUCED_TRANSITION}
      className="group flex items-center gap-1"
    >
      {tx.kind === "transfer" ? (
        <button
          type="button"
          onClick={() => openEdit(tx)}
          className="press flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-xl"
            style={{
              background: `color-mix(in oklch, ${color} 22%, transparent)`,
              color,
            }}
            aria-hidden="true"
          >
            <Icon className="size-5" />
          </span>
          {rowDetails}
        </button>
      ) : (
        <>
          <Popover open={tagPopoverOpen} onOpenChange={setTagPopoverOpen}>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  data-keep-sheet-open="true"
                  title="Change category tag"
                  aria-label={`Change category tag for ${title}`}
                  className="press ml-2 flex size-10 shrink-0 items-center justify-center rounded-xl transition-shadow hover:ring-2 hover:ring-ring/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  style={{
                    background: `color-mix(in oklch, ${color} 22%, transparent)`,
                    color,
                  }}
                />
              }
            >
              <Icon className="size-5" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent
              align="start"
              sideOffset={6}
              data-keep-sheet-open="true"
              className="w-72 gap-2 p-2.5"
            >
              {tagPopoverOpen ? (
                <TransactionTagPopoverBody
                  tx={tx}
                  onClose={() => setTagPopoverOpen(false)}
                />
              ) : null}
            </PopoverContent>
          </Popover>

          <button
            type="button"
            onClick={() => openEdit(tx)}
            className="press flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {rowDetails}
          </button>
        </>
      )}

      {showDelete ? (
        <button
          type="button"
          onClick={handleDelete}
          aria-label={`Delete ${title}`}
          className="press flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground opacity-100 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:opacity-0 md:group-hover:opacity-100"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </motion.li>
  );
}
