"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftRight, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteTransactionAction,
  restoreTransactionAction,
} from "@/lib/actions/transactions";
import { formatINR } from "@/lib/format/currency";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useQuickAdd } from "./quick-add-provider";

/**
 * Global confirmation popup for deleting any transaction entry.
 * Displays the entry's title, date, category/account context, and amount
 * before committing deletion, and renders elevated (`z-[60]`) above any open Sheet.
 */
export function GlobalDeleteTransactionDialog() {
  const router = useRouter();
  const {
    accounts,
    categories,
    deleteRequest,
    clearDeleteTransaction,
    emitTransactionEvent,
  } = useQuickAdd();
  const [isDeleting, setIsDeleting] = useState(false);

  const tx = deleteRequest?.transaction ?? null;
  const open = Boolean(tx);

  async function handleConfirmDelete() {
    if (!deleteRequest || isDeleting) return;
    const { transaction: deletedTx, onConfirmed } = deleteRequest;

    setIsDeleting(true);
    try {
      const res = await deleteTransactionAction(deletedTx.id);
      if (!res.ok) {
        toast.error(res.error ?? "Could not delete transaction.");
        return;
      }

      emitTransactionEvent({ type: "delete", transaction: deletedTx });
      clearDeleteTransaction();
      onConfirmed?.();
      router.refresh();

      toast("Transaction deleted", {
        duration: 5000,
        action: {
          label: "Undo",
          onClick: async () => {
            const restored = await restoreTransactionAction(deletedTx);
            if (restored.ok && restored.transaction) {
              emitTransactionEvent({
                type: "restore",
                transaction: restored.transaction,
              });
              toast.success("Transaction restored");
              router.refresh();
            } else {
              toast.error(restored.error ?? "Could not restore transaction.");
            }
          },
        },
      });
    } finally {
      setIsDeleting(false);
    }
  }

  if (!tx) {
    return (
      <Dialog open={false} onOpenChange={() => {}}>
        <DialogContent open={false} elevated closeLabel="Cancel delete">
          <div />
        </DialogContent>
      </Dialog>
    );
  }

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
      : resolveCategoryColor(
          category?.color,
          category?.icon,
          Math.max(0, categoryIndex),
        );

  const entryTitle = tx.title || category?.name || "Transfer";
  const subtitle =
    tx.kind === "transfer"
      ? `${account?.name ?? "Account"} → ${toAccount?.name ?? "Account"}`
      : `${category?.name ?? "Uncategorised"} · ${account?.name ?? ""}`;
  const formattedDate = new Date(
    `${tx.occurred_on}T00:00:00`,
  ).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isDeleting) {
          clearDeleteTransaction();
        }
      }}
    >
      <DialogContent
        open={open}
        elevated
        closeLabel="Cancel delete"
        className="max-w-md"
      >
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-semibold">
              Delete transaction?
            </DialogTitle>
            <DialogDescription>
              Check this entry before removing it. You can still undo right
              after deleting.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted/40 p-3.5">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                background: `color-mix(in oklch, ${color} 20%, transparent)`,
                color,
              }}
              aria-hidden="true"
            >
              <Icon className="size-5" />
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate text-sm font-semibold text-foreground">
                  {entryTitle}
                </p>
                <span
                  className={cn(
                    "shrink-0 text-sm font-semibold tabular-nums",
                    tx.kind === "income" && "text-income",
                    tx.kind === "expense" && "text-foreground",
                    tx.kind === "transfer" && "text-muted-foreground",
                  )}
                >
                  {tx.kind === "income" ? "+" : tx.kind === "expense" ? "−" : ""}
                  {formatINR(tx.amount)}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {formattedDate} · {subtitle}
              </p>
              {tx.description ? (
                <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground/90">
                  {tx.description}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={clearDeleteTransaction}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="gap-1.5"
            >
              {isDeleting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="size-4" aria-hidden="true" />
              )}
              Delete entry
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
