"use client";

import { useState, type FormEvent } from "react";
import { CheckCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { recordPartialSettlementAction } from "@/lib/actions/people";
import { formatINR } from "@/lib/format/currency";
import { extractErrorReason } from "@/lib/format/error";
import type {
  PersonRecord,
  TransactionShareSettlement,
} from "@/lib/types/finance";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PersonAvatar } from "./person-avatar";

export interface SettleShareTarget {
  transactionId: string;
  title: string;
  person: PersonRecord;
  originalShare: number;
  returned: number;
  netShare: number;
  settled: number;
  remaining: number;
}

function localDateISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function localTimeHHMM(d = new Date()) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function combineDateTime(dateIso: string, timeStr: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const [hh, mm] = (timeStr || "00:00").split(":").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
}

export function SettleShareDialog({
  target,
  onClose,
  onSaved,
}: {
  target: SettleShareTarget | null;
  onClose: () => void;
  onSaved: (settlement: TransactionShareSettlement) => void;
}) {
  const open = target !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        open={open}
        closeLabel="Close settle payment"
        className="max-w-md"
      >
        {target ? (
          <SettleShareForm
            key={`${target.transactionId}-${target.person.id}`}
            target={target}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : (
          <div />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SettleShareForm({
  target,
  onClose,
  onSaved,
}: {
  target: SettleShareTarget;
  onClose: () => void;
  onSaved: (settlement: TransactionShareSettlement) => void;
}) {
  const [amountStr, setAmountStr] = useState(
    target.remaining > 0 ? String(target.remaining) : "",
  );
  const [dateIso, setDateIso] = useState(() => localDateISO());
  const [timeStr, setTimeStr] = useState(() => localTimeHHMM());
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const numericAmount = Math.round((Number(amountStr) || 0) * 100) / 100;
  const halfAmount = Math.round((target.remaining / 2) * 100) / 100;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (numericAmount <= 0) {
      setError("Enter a payment amount greater than zero.");
      return;
    }
    if (numericAmount > target.remaining + 0.004) {
      setError(
        `Amount exceeds remaining balance (${formatINR(target.remaining)}).`,
      );
      return;
    }

    setPending(true);
    try {
      const res = await recordPartialSettlementAction({
        transactionId: target.transactionId,
        personId: target.person.id,
        amount: numericAmount,
        settledAt: combineDateTime(dateIso, timeStr),
        note: note.trim() || undefined,
      });
      if (!res.ok || !res.settlement) {
        setError(res.error ?? "Could not record settlement.");
        return;
      }
      toast.success(
        `Recorded ${formatINR(numericAmount)} from ${target.person.name}`,
      );
      onSaved(res.settlement);
      onClose();
    } catch (err) {
      setError(extractErrorReason(err, "Could not record settlement."));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="font-heading text-lg font-semibold">
          Record payment from {target.person.name}
        </DialogTitle>
        <DialogDescription>{target.title}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-1.5 rounded-2xl border border-border bg-muted/40 p-3.5 text-xs tabular-nums">
        <div className="flex items-center gap-2 pb-1">
          <PersonAvatar
            name={target.person.name}
            seed={target.person.id}
            size="xs"
          />
          <span className="font-medium text-foreground">
            {target.person.name}&rsquo;s balance
          </span>
        </div>
        <div className="flex items-center justify-between text-muted-foreground">
          <span>Original share</span>
          <span>{formatINR(target.originalShare)}</span>
        </div>
        {target.returned > 0 ? (
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Less returns</span>
            <span>−{formatINR(target.returned)}</span>
          </div>
        ) : null}
        {target.settled > 0 ? (
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Less paid so far</span>
            <span>−{formatINR(target.settled)}</span>
          </div>
        ) : null}
        <div className="mt-1 flex items-center justify-between border-t border-border pt-1.5 text-sm font-semibold">
          <span>Remaining due</span>
          <span className="text-income">{formatINR(target.remaining)}</span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="settle-amount">Payment received</Label>
          <div className="flex items-center gap-2">
            {target.remaining > 1 ? (
              <button
                type="button"
                onClick={() => setAmountStr(String(halfAmount))}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Half ({formatINR(halfAmount)})
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setAmountStr(String(target.remaining))}
              className="text-xs font-medium text-primary hover:underline"
            >
              Full ({formatINR(target.remaining)})
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-input bg-card px-3 focus-within:ring-3 focus-within:ring-ring/50">
          <span className="font-heading text-xl font-semibold text-income">
            ₹
          </span>
          <input
            id="settle-amount"
            autoFocus
            inputMode="decimal"
            placeholder="0"
            value={amountStr}
            onChange={(e) =>
              setAmountStr(e.target.value.replace(/[^\d.]/g, ""))
            }
            className="h-12 w-full bg-transparent font-heading text-xl font-semibold text-income tabular-nums outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="settle-date">Payment date</Label>
          <DatePicker
            id="settle-date"
            value={dateIso}
            max="2030-12-31"
            onChange={setDateIso}
            ariaLabel="Payment date"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="settle-time">Time</Label>
          <Input
            id="settle-time"
            type="time"
            value={timeStr}
            onChange={(e) => setTimeStr(e.target.value)}
            className="h-10 tabular-nums"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="settle-note">
          Note{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id="settle-note"
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
          placeholder="GPay, Cash, Bank transfer…"
          className="h-10"
        />
      </div>

      {numericAmount > 0 && numericAmount < target.remaining ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          Remaining after this payment:{" "}
          <span className="font-medium text-foreground">
            {formatINR(
              Math.round((target.remaining - numericAmount) * 100) / 100,
            )}
          </span>
        </p>
      ) : null}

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
          onClick={onClose}
          className="press"
        >
          Cancel
        </Button>
        <Button type="submit" disabled={pending} className="press gap-1.5">
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCheck className="size-4" aria-hidden="true" />
          )}
          {pending ? "Saving…" : "Record payment"}
        </Button>
      </div>
    </form>
  );
}
