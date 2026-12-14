"use client";

import Link from "next/link";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeftRight, Trash2, Users } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  getPersonShareBreakdown,
  getSpendAmount,
  returnedTotal,
  settledShareTotal,
} from "@/lib/analytics/spend";
import { formatINR } from "@/lib/format/currency";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import { VAULT_REDUCED_TRANSITION } from "@/lib/motion";
import type { TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { PersonAvatar } from "@/components/features/people/person-avatar";
import { useQuickAdd } from "./quick-add-provider";
import { TransactionTagPopoverBody } from "./transaction-tag-popover";

/**
 * Streamlined 3-column transaction row:
 * Column 1: Category [Icon + Name] (clickable to switch/add tag on the fly)
 * Column 2: Title & Account (plus optional date label)
 * Column 3: Right-aligned tabular INR amount
 */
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
  const { categories, accounts, people, openEdit, requestDeleteTransaction } =
    useQuickAdd();
  const shares = tx.kind === "expense" ? (tx.shares ?? []) : [];
  const owed = shares.reduce(
    (sum, s) =>
      sum + Math.max(0, getPersonShareBreakdown(tx, s.person_id).remaining),
    0,
  );
  const returned = returnedTotal(tx);
  const settled = settledShareTotal(tx);
  const displayAmount =
    returned > 0 || settled > 0 ? getSpendAmount(tx) : tx.amount;
  const taggedNames = shares
    .map((s) => people.find((p) => p.id === s.person_id)?.name)
    .filter((n): n is string => Boolean(n));

  const categoryIndex = categories.findIndex((c) => c.id === tx.category_id);
  const category = categoryIndex >= 0 ? categories[categoryIndex] : undefined;
  const account = accounts.find((a) => a.id === tx.account_id);
  const toAccount = accounts.find((a) => a.id === tx.transfer_account_id);

  const sharedMeta = tx.shared_settlement;
  const Icon =
    tx.kind === "transfer"
      ? ArrowLeftRight
      : sharedMeta && !category
        ? Users
        : getCategoryIcon(category?.icon);
  const color =
    tx.kind === "transfer"
      ? "var(--chart-4)"
      : sharedMeta && !category
        ? "var(--expense)"
        : resolveCategoryColor(
            category?.color,
            category?.icon,
            Math.max(0, categoryIndex),
          );

  const categoryLabel =
    tx.kind === "transfer"
      ? "Transfer"
      : (category?.name ?? sharedMeta?.category_name ?? "Uncategorised");
  const title = tx.title || categoryLabel;
  const accountText = sharedMeta
    ? `Paid to ${sharedMeta.owner_name}`
    : tx.kind === "transfer"
      ? `${account?.name ?? "Account"} → ${toAccount?.name ?? "Account"}`
      : (account?.name ?? "Account");
  const dateLabel = new Date(`${tx.occurred_on}T00:00:00`).toLocaleDateString(
    "en-IN",
    { day: "numeric", month: "short" },
  );
  const origDateLabel = sharedMeta
    ? new Date(`${sharedMeta.original_occurred_on}T00:00:00`).toLocaleDateString(
        "en-IN",
        { day: "numeric", month: "short" },
      )
    : null;
  const isSyncing = tx.id.startsWith("temp-");
  const subtitle = sharedMeta
    ? `Added by ${sharedMeta.owner_name} · Paid towards ${sharedMeta.owner_name} · ${origDateLabel} total ${formatINR(sharedMeta.original_total_amount)}`
    : showDate
      ? `${dateLabel} · ${accountText}`
      : accountText;

  function handleDelete() {
    requestDeleteTransaction(tx);
  }

  const categoryChip = (
    <span className="flex min-w-0 items-center gap-2">
      <span
        className="flex size-7 shrink-0 items-center justify-center rounded-lg"
        style={{
          background: `color-mix(in oklch, ${color} 18%, transparent)`,
          color,
        }}
        aria-hidden="true"
      >
        <Icon className="size-4" />
      </span>
      <span className="truncate text-xs font-medium text-muted-foreground sm:text-[13px]">
        {categoryLabel}
      </span>
    </span>
  );

  const titleAndAmount = (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-medium text-foreground">
            {title}
          </span>
          {sharedMeta ? (
            <span className="shrink-0 rounded-full bg-expense/12 px-2 py-0.5 text-[10px] font-semibold text-expense">
              Settled by {sharedMeta.owner_name}
            </span>
          ) : null}
          {isSyncing ? (
            <span className="shrink-0 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-medium text-primary">
              Syncing
            </span>
          ) : null}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <span className="truncate">{subtitle}</span>
          {shares.length > 0 ? (
            <span
              className="flex shrink-0 items-center gap-1"
              title={`With ${taggedNames.join(", ")}`}
            >
              <span className="flex -space-x-1.5">
                {shares.slice(0, 3).map((s) => {
                  const name =
                    people.find((p) => p.id === s.person_id)?.name ?? "?";
                  return (
                    <PersonAvatar
                      key={s.person_id}
                      name={name}
                      seed={s.person_id}
                      size="xs"
                      className="ring-2 ring-card"
                    />
                  );
                })}
              </span>
              {shares.length > 3 ? (
                <span>+{shares.length - 3}</span>
              ) : null}
              {owed > 0 ? (
                <span className="text-income tabular-nums">
                  owes {formatINR(owed)}
                </span>
              ) : null}
              <span className="sr-only">
                With {taggedNames.join(", ")}
              </span>
            </span>
          ) : null}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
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
                      : "var(--expense)",
              }
            : undefined
        }
        transition={{ duration: 0.3 }}
        className={cn(
          "shrink-0 text-right text-sm font-semibold tabular-nums",
          tx.kind === "income" && "text-income",
          tx.kind === "expense" && "text-expense",
          tx.kind === "transfer" && "text-muted-foreground",
        )}
      >
        {tx.kind === "income" ? "+" : ""}
        {formatINR(displayAmount)}
      </motion.span>
      {returned > 0 || settled > 0 ? (
        <span
          className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums"
          title={`Net spend ${formatINR(displayAmount)} of ${formatINR(tx.amount)}${returned > 0 ? ` (${formatINR(returned)} returned)` : ""}${settled > 0 ? ` (${formatINR(settled)} paid back)` : ""}`}
        >
          {formatINR(tx.amount)} total
          {returned > 0 ? ` · −${formatINR(returned)} ret` : ""}
          {settled > 0 ? ` · ${formatINR(settled)} settled` : ""}
        </span>
      ) : sharedMeta ? (
        <span
          className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums"
          title={`Marked settled by ${sharedMeta.owner_name}; debited from your expenses`}
        >
          Paid · Debited
        </span>
      ) : null}
      </span>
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
      {sharedMeta ? (
        <Link
          href="/shared"
          prefetch={true}
          className="press flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-2.5 text-left hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:gap-3"
        >
          <span className="w-24 shrink-0 sm:w-32 md:w-36">{categoryChip}</span>
          {titleAndAmount}
        </Link>
      ) : tx.kind === "transfer" ? (
        <button
          type="button"
          disabled={isSyncing}
          onClick={() => openEdit(tx)}
          className="press flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-2.5 text-left hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-75 sm:gap-3"
        >
          <span className="w-24 shrink-0 sm:w-32 md:w-36">{categoryChip}</span>
          {titleAndAmount}
        </button>
      ) : (
        <>
          <Popover
            open={!isSyncing && tagPopoverOpen}
            onOpenChange={(next) => {
              if (!isSyncing) setTagPopoverOpen(next);
            }}
          >
            <PopoverTrigger
              render={
                <button
                  type="button"
                  disabled={isSyncing}
                  data-keep-sheet-open="true"
                  title="Change category tag"
                  aria-label={`Change category tag for ${title} (${categoryLabel})`}
                  className="press flex w-24 shrink-0 items-center rounded-xl px-2 py-2 text-left transition-colors hover:bg-muted/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-75 sm:w-32 md:w-36"
                />
              }
            >
              {categoryChip}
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
            disabled={isSyncing}
            onClick={() => openEdit(tx)}
            className="press flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-2.5 text-left hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-75"
          >
            {titleAndAmount}
          </button>
        </>
      )}

      {showDelete && !sharedMeta ? (
        <button
          type="button"
          onClick={handleDelete}
          aria-label={`Delete ${title}`}
          className="press mr-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground opacity-100 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:opacity-0 md:group-hover:opacity-100"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </motion.li>
  );
}
