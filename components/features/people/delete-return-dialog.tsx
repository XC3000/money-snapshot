"use client";

import { useState } from "react";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteReturnAction } from "@/lib/actions/people";
import { formatINR } from "@/lib/format/currency";
import { extractErrorReason } from "@/lib/format/error";
import type { TransactionReturn } from "@/lib/types/finance";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";

export interface DeleteReturnTarget {
  transactionId: string;
  returnRecord: TransactionReturn;
  title?: string;
}

function formatTimestampShort(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Confirmation modal shown before deleting a recorded return/refund entry.
 * Renders elevated (`z-[60]`) so it appears cleanly above an open transaction sheet.
 */
export function DeleteReturnDialog({
  target,
  onClose,
  onDeleted,
}: {
  target: DeleteReturnTarget | null;
  onClose: () => void;
  onDeleted: (deleted: DeleteReturnTarget) => void;
}) {
  const { accounts, people } = useQuickAdd();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = target !== null;

  async function handleConfirmDelete() {
    if (!target) return;
    setError(null);
    setPending(true);
    try {
      const res = await deleteReturnAction(target.returnRecord.id);
      if (!res.ok) {
        setError(res.error ?? "Could not delete return.");
        return;
      }
      toast.success("Return removed");
      onDeleted(target);
      onClose();
    } catch (err) {
      setError(extractErrorReason(err, "Could not delete return."));
    } finally {
      setPending(false);
    }
  }

  const ret = target?.returnRecord;
  const account = ret
    ? accounts.find((a) => a.id === ret.account_id)
    : undefined;
  const allocatedNames = ret
    ? ret.allocations
        .map((a) => {
          const p = people.find((person) => person.id === a.person_id);
          return p ? `${p.name} (${formatINR(a.amount)})` : formatINR(a.amount);
        })
    : [];

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !pending) {
          setError(null);
          onClose();
        }
      }}
    >
      <DialogContent
        open={open}
        elevated
        closeLabel="Cancel delete return"
        className="max-w-md"
      >
        {target && ret ? (
          <div className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="font-heading text-lg font-semibold">
                Delete return?
              </DialogTitle>
              <DialogDescription>
                This will remove the refund entry and revert its account credit
                and any share reductions.
              </DialogDescription>
            </DialogHeader>

            <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted/40 p-3.5">
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground"
                aria-hidden="true"
              >
                <RotateCcw className="size-4" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {target.title || "Return"}
                  </p>
                  <span className="num shrink-0 text-sm font-semibold text-foreground tabular-nums">
                    −{formatINR(ret.amount)}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {formatTimestampShort(ret.occurred_at)}
                  {account ? ` · → ${account.name}` : ""}
                </p>
                {ret.note ? (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground/90">
                    {ret.note}
                  </p>
                ) : null}
                {allocatedNames.length > 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Allocated to {allocatedNames.join(", ")}
                  </p>
                ) : null}
              </div>
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setError(null);
                  onClose();
                }}
                className="press"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={pending}
                onClick={() => void handleConfirmDelete()}
                className="press gap-1.5"
              >
                {pending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="size-4" aria-hidden="true" />
                )}
                {pending ? "Deleting…" : "Delete return"}
              </Button>
            </div>
          </div>
        ) : (
          <div />
        )}
      </DialogContent>
    </Dialog>
  );
}
