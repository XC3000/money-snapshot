"use client";

import { ArrowLeftRight, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { logFailedMutationAction } from "@/lib/actions/activity";
import {
  deleteTransactionAction,
  restoreTransactionAction,
} from "@/lib/actions/transactions";
import { formatINR } from "@/lib/format/currency";
import { extractErrorDetails, extractErrorReason } from "@/lib/format/error";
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
  const {
    accounts,
    categories,
    deleteRequest,
    clearDeleteTransaction,
    emitTransactionEvent,
    pushOptimisticActivity,
    resolveOptimisticActivity,
  } = useQuickAdd();

  const tx = deleteRequest?.transaction ?? null;
  const open = Boolean(tx);

  function handleConfirmDelete() {
    if (!deleteRequest) return;
    const { transaction: deletedTx, onConfirmed } = deleteRequest;
    const activityKey = `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const kindWord =
      deletedTx.kind === "income"
        ? "income"
        : deletedTx.kind === "transfer"
          ? "transfer"
          : "expense";
    const summaryLabel = deletedTx.title ? ` · ${deletedTx.title}` : "";

    emitTransactionEvent({
      type: "delete",
      tempId: deletedTx.id,
      transaction: deletedTx,
    });
    pushOptimisticActivity({
      tempKey: activityKey,
      action: "transaction.deleted",
      entityType: "transaction",
      entityId: deletedTx.id,
      summary: `Deleted ${kindWord} ${formatINR(deletedTx.amount)}${summaryLabel}`,
      details: {
        amount: deletedTx.amount,
        kind: deletedTx.kind,
        occurred_on: deletedTx.occurred_on,
        title: deletedTx.title,
      },
    });
    clearDeleteTransaction();
    onConfirmed?.();

    const pendingDelete = (async () => {
      try {
        const res = await deleteTransactionAction(deletedTx.id);
        if (!res.ok) {
          emitTransactionEvent({
            type: "restore",
            tempId: deletedTx.id,
            transaction: deletedTx,
          });
          const msg = res.error ?? "Could not delete transaction.";
          resolveOptimisticActivity(activityKey, {
            status: "failed",
            errorMessage: msg,
          });
          toast.error(`${msg} Entry was restored.`);
          return false;
        }
        emitTransactionEvent({
          type: "commit",
          tempId: deletedTx.id,
          transaction: deletedTx,
        });
        resolveOptimisticActivity(activityKey, {
          status: "succeeded",
          entityId: deletedTx.id,
        });
        return true;
      } catch (err) {
        emitTransactionEvent({
          type: "restore",
          tempId: deletedTx.id,
          transaction: deletedTx,
        });
        const msg = extractErrorReason(
          err,
          "Unexpected network or server failure while deleting.",
        );
        const errorDetails = {
          ...extractErrorDetails(err),
          stage: "client_catch",
        };
        resolveOptimisticActivity(activityKey, {
          status: "failed",
          errorMessage: msg,
          errorDetails,
        });
        void logFailedMutationAction({
          entityType: "transaction",
          entityId: deletedTx.id,
          summary: `Failed to delete ${kindWord} ${formatINR(deletedTx.amount)}${summaryLabel}`,
          errorMessage: msg,
          details: {
            amount: deletedTx.amount,
            occurred_on: deletedTx.occurred_on,
            ...errorDetails,
          },
        });
        toast.error(`${msg} Entry was restored.`);
        return false;
      }
    })();

    toast("Transaction deleted", {
      duration: 5000,
      action: {
        label: "Undo",
        onClick: () => {
          void (async () => {
            const didDelete = await pendingDelete;
            if (!didDelete) return;
            emitTransactionEvent({ type: "restore", transaction: deletedTx });
            const restoreKey = `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            pushOptimisticActivity({
              tempKey: restoreKey,
              action: "transaction.restored",
              entityType: "transaction",
              entityId: deletedTx.id,
              summary: `Restored ${kindWord} ${formatINR(deletedTx.amount)}${summaryLabel}`,
            });
            try {
              const restored = await restoreTransactionAction(deletedTx);
              if (restored.ok && restored.transaction) {
                emitTransactionEvent({
                  type: "restore",
                  transaction: restored.transaction,
                });
                resolveOptimisticActivity(restoreKey, {
                  status: "succeeded",
                  entityId: restored.transaction.id,
                });
                toast.success("Transaction restored");
              } else {
                emitTransactionEvent({ type: "delete", transaction: deletedTx });
                const msg = restored.error ?? "Could not restore transaction.";
                resolveOptimisticActivity(restoreKey, {
                  status: "failed",
                  errorMessage: msg,
                });
                toast.error(msg);
              }
            } catch (err) {
              emitTransactionEvent({ type: "delete", transaction: deletedTx });
              const msg = extractErrorReason(
                err,
                "Unexpected network or server failure while restoring.",
              );
              const errorDetails = {
                ...extractErrorDetails(err),
                stage: "client_catch",
              };
              resolveOptimisticActivity(restoreKey, {
                status: "failed",
                errorMessage: msg,
                errorDetails,
              });
              void logFailedMutationAction({
                entityType: "transaction",
                entityId: deletedTx.id,
                summary: `Failed to restore ${kindWord} ${formatINR(deletedTx.amount)}${summaryLabel}`,
                errorMessage: msg,
                details: {
                  amount: deletedTx.amount,
                  occurred_on: deletedTx.occurred_on,
                  ...errorDetails,
                },
              });
              toast.error(msg);
            }
          })();
        },
      },
    });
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
        if (!nextOpen) {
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
              onClick={clearDeleteTransaction}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              className="gap-1.5"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete entry
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
