"use client";

import { CheckCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatINR } from "@/lib/format/currency";
import type { PersonRecord } from "@/lib/types/finance";
import { PersonAvatar } from "./person-avatar";

export interface SettleAllTarget {
  person: PersonRecord;
  outstandingAmount: number;
  pendingCount?: number;
}

/**
 * Confirmation modal shown before settling all pending shared expenses for a
 * person across `/people` and `/people/[id]`.
 */
export function SettleAllDialog({
  target,
  pending,
  onCancel,
  onConfirm,
}: {
  target: SettleAllTarget | null;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const open = target !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !pending) {
          onCancel();
        }
      }}
    >
      <DialogContent
        open={open}
        closeLabel="Cancel settle all"
        className="max-w-md"
      >
        {target ? (
          <div className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="font-heading text-lg font-semibold">
                Settle all pending transactions?
              </DialogTitle>
              <DialogDescription>
                You&apos;re about to mark all pending shares with{" "}
                <span className="font-medium text-foreground">
                  {target.person.name}
                </span>{" "}
                as settled. Are you sure you want to continue?
              </DialogDescription>
            </DialogHeader>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-muted/40 p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <PersonAvatar
                  name={target.person.name}
                  seed={target.person.id}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {target.person.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {typeof target.pendingCount === "number"
                      ? `${target.pendingCount} pending ${target.pendingCount === 1 ? "transaction" : "transactions"}`
                      : "All pending transactions"}
                  </p>
                </div>
              </div>
              <span className="num shrink-0 font-heading text-base font-semibold text-income tabular-nums">
                {formatINR(target.outstandingAmount)}
              </span>
            </div>

            <p className="text-xs text-muted-foreground">
              Settled amounts are deducted from your net spend across Dashboard,
              Month view, and Transactions.
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={onCancel}
                className="press"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={pending}
                onClick={onConfirm}
                className="press gap-1.5"
              >
                {pending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCheck className="size-4" aria-hidden="true" />
                )}
                {pending ? "Settling…" : "Yes, settle all"}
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
