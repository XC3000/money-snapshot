"use client";

import { ArrowRight, Check, Sparkles, Tag } from "lucide-react";
import { toast } from "sonner";
import { logFailedMutationAction } from "@/lib/actions/activity";
import { updateTransactionCategoryAction } from "@/lib/actions/transactions";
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
 * Confirmation pop-up shown whenever a user updates a transaction's category
 * tag on the fly by clicking its icon across Overview, Transactions, or Month view.
 */
export function GlobalChangeCategoryDialog() {
  const {
    accounts,
    categories,
    categoryChangeRequest,
    clearCategoryChange,
    addCategoryLocal,
    emitTransactionEvent,
    pushOptimisticActivity,
    resolveOptimisticActivity,
  } = useQuickAdd();

  const request = categoryChangeRequest;
  const open = Boolean(request);

  function handleConfirm() {
    if (!request) return;
    const { transaction, nextCategory, customCategoryName } = request;
    const trimmedCustom = customCategoryName?.trim();
    const targetName = nextCategory?.name ?? trimmedCustom ?? "category";
    const activityKey = `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const optimisticTx = nextCategory
      ? { ...transaction, category_id: nextCategory.id }
      : transaction;

    emitTransactionEvent({
      type: "upsert_optimistic",
      tempId: transaction.id,
      transaction: optimisticTx,
      previousTransaction: transaction,
    });
    pushOptimisticActivity({
      tempKey: activityKey,
      action: "transaction.category_updated",
      entityType: "transaction",
      entityId: transaction.id,
      summary: `Retagged ${formatINR(transaction.amount)}${transaction.title ? ` · ${transaction.title}` : ""} → ${targetName}`,
      details: { amount: transaction.amount, target_category: targetName },
    });

    toast.success(
      trimmedCustom
        ? `Updating category to "${trimmedCustom}"`
        : `Updated category to "${targetName}"`,
    );

    clearCategoryChange();

    void (async () => {
      try {
        const res = await updateTransactionCategoryAction({
          transactionId: transaction.id,
          categoryId: nextCategory?.id ?? null,
          customCategoryName: trimmedCustom || undefined,
        });

        if (!res.ok || !res.transaction) {
          emitTransactionEvent({
            type: "rollback",
            tempId: transaction.id,
            transaction: optimisticTx,
            previousTransaction: transaction,
          });
          const msg = res.error ?? "Could not update category tag.";
          resolveOptimisticActivity(activityKey, {
            status: "failed",
            errorMessage: msg,
          });
          toast.error(`${msg} Tag was reverted.`);
          return;
        }

        if (res.createdCategory) {
          addCategoryLocal(res.createdCategory);
        }

        emitTransactionEvent({
          type: "commit",
          tempId: transaction.id,
          transaction: res.transaction,
        });
        resolveOptimisticActivity(activityKey, {
          status: "succeeded",
          entityId: res.transaction.id,
        });
      } catch (err) {
        emitTransactionEvent({
          type: "rollback",
          tempId: transaction.id,
          transaction: optimisticTx,
          previousTransaction: transaction,
        });
        const msg = extractErrorReason(
          err,
          "Unexpected network or server failure while updating category tag.",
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
          entityId: transaction.id,
          summary: `Failed tag change on ${formatINR(transaction.amount)} → ${targetName}`,
          errorMessage: msg,
          details: errorDetails,
        });
        toast.error(`${msg} Tag was reverted.`);
      }
    })();
  }

  if (!request) {
    return (
      <Dialog open={false} onOpenChange={() => {}}>
        <DialogContent open={false} elevated closeLabel="Cancel category update">
          <div />
        </DialogContent>
      </Dialog>
    );
  }

  const tx = request.transaction;
  const oldIndex = categories.findIndex((c) => c.id === tx.category_id);
  const oldCategory = oldIndex >= 0 ? categories[oldIndex] : undefined;
  const OldIcon = oldCategory ? getCategoryIcon(oldCategory.icon) : Tag;
  const oldColor = oldCategory
    ? resolveCategoryColor(
        oldCategory.color,
        oldCategory.icon,
        Math.max(0, oldIndex),
      )
    : undefined;

  const newCat = request.nextCategory;
  const newIndex = newCat
    ? categories.findIndex((c) => c.id === newCat.id)
    : -1;
  const NewIcon = newCat ? getCategoryIcon(newCat.icon) : Sparkles;
  const newColor = newCat
    ? resolveCategoryColor(newCat.color, newCat.icon, Math.max(0, newIndex))
    : undefined;
  const newLabel =
    newCat?.name ?? request.customCategoryName?.trim() ?? "New category";
  const isNewCustom = !newCat && Boolean(request.customCategoryName?.trim());

  const account = accounts.find((a) => a.id === tx.account_id);
  const entryTitle = tx.title || oldCategory?.name || "Transaction";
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
          clearCategoryChange();
        }
      }}
    >
      <DialogContent
        open={open}
        elevated
        closeLabel="Cancel category update"
        className="max-w-md"
      >
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-semibold">
              Update category tag?
            </DialogTitle>
            <DialogDescription>
              Confirm moving this transaction to the selected category tag.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/40 p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {entryTitle}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {formattedDate}
                  {account ? ` · ${account.name}` : ""}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 text-sm font-semibold tabular-nums",
                  tx.kind === "income" ? "text-income" : "text-foreground",
                )}
              >
                {tx.kind === "income" ? "+" : "−"}
                {formatINR(tx.amount)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">
                <OldIcon
                  className="size-3.5 shrink-0"
                  style={oldColor ? { color: oldColor } : undefined}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {oldCategory?.name ?? "Uncategorised"}
                </span>
              </span>

              <ArrowRight
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />

              <span
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-transparent px-2.5 py-1 text-xs font-semibold text-foreground"
                style={{
                  background: newColor
                    ? `color-mix(in oklch, ${newColor} 24%, transparent)`
                    : "color-mix(in oklch, var(--primary) 18%, transparent)",
                }}
              >
                <NewIcon
                  className={cn(
                    "size-3.5 shrink-0",
                    !newColor && "text-primary",
                  )}
                  style={newColor ? { color: newColor } : undefined}
                  aria-hidden="true"
                />
                <span className="truncate">{newLabel}</span>
                {isNewCustom ? (
                  <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    New
                  </span>
                ) : null}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={clearCategoryChange}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="gold"
              onClick={handleConfirm}
              className="gap-1.5"
            >
              <Check className="size-4" aria-hidden="true" />
              Confirm update
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
