"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { recordReturnAction, updateReturnAction } from "@/lib/actions/people";
import { formatINR } from "@/lib/format/currency";
import { extractErrorReason } from "@/lib/format/error";
import type {
  TransactionReturn,
  TransactionShare,
} from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { PersonAvatar } from "./person-avatar";

export interface ReturnDialogTarget {
  transactionId: string;
  title: string;
  originalAmount: number;
  accountId: string;
  shares: TransactionShare[];
  returns: TransactionReturn[];
  focusPersonId?: string;
  /** When set, edits this existing return entry instead of recording a new one. */
  editingReturn?: TransactionReturn;
}

type AllocationMode = "focus" | "self" | "equal" | "custom";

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

function parseLocalDateAndTime(iso?: string): {
  dateIso: string;
  timeStr: string;
} {
  if (!iso) return { dateIso: localDateISO(), timeStr: localTimeHHMM() };
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return { dateIso: localDateISO(), timeStr: localTimeHHMM() };
  }
  return { dateIso: localDateISO(dt), timeStr: localTimeHHMM(dt) };
}

function roundCurrency(v: number) {
  return Math.round(v * 100) / 100;
}

export function ReturnDialog({
  target,
  onClose,
  onSaved,
}: {
  target: ReturnDialogTarget | null;
  onClose: () => void;
  onSaved: (record: TransactionReturn) => void;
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
        closeLabel={
          target?.editingReturn ? "Close edit return" : "Close record return"
        }
        className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto"
      >
        {target ? (
          <ReturnDialogForm
            key={`${target.transactionId}-${target.editingReturn?.id ?? "new"}-${target.focusPersonId ?? "any"}`}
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

function ReturnDialogForm({
  target,
  onClose,
  onSaved,
}: {
  target: ReturnDialogTarget;
  onClose: () => void;
  onSaved: (record: TransactionReturn) => void;
}) {
  const { accounts, people } = useQuickAdd();
  const editingReturn = target.editingReturn;
  const isEdit = Boolean(editingReturn);

  const otherReturns = useMemo(
    () =>
      editingReturn
        ? target.returns.filter((r) => r.id !== editingReturn.id)
        : target.returns,
    [target.returns, editingReturn],
  );

  const alreadyReturned = useMemo(
    () => otherReturns.reduce((s, r) => s + Number(r.amount || 0), 0),
    [otherReturns],
  );
  const maxRefundable = Math.max(
    0,
    roundCurrency(target.originalAmount - alreadyReturned),
  );

  const personCaps = useMemo(() => {
    const returnedByPerson = new Map<string, number>();
    for (const r of otherReturns) {
      for (const a of r.allocations) {
        returnedByPerson.set(
          a.person_id,
          (returnedByPerson.get(a.person_id) ?? 0) + Number(a.amount || 0),
        );
      }
    }
    return target.shares.map((s) => {
      const person = people.find((p) => p.id === s.person_id);
      const prev = returnedByPerson.get(s.person_id) ?? 0;
      const remainingShare = Math.max(0, roundCurrency(s.share_amount - prev));
      return {
        personId: s.person_id,
        name: person?.name ?? "Person",
        originalShare: s.share_amount,
        remainingShare,
      };
    });
  }, [target.shares, otherReturns, people]);

  const defaultFocusId = useMemo(() => {
    if (
      target.focusPersonId &&
      personCaps.some((p) => p.personId === target.focusPersonId)
    ) {
      return target.focusPersonId;
    }
    if (personCaps.length === 1) return personCaps[0].personId;
    return undefined;
  }, [target.focusPersonId, personCaps]);

  const activeAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          !a.archived ||
          a.id === target.accountId ||
          a.id === editingReturn?.account_id,
      ),
    [accounts, target.accountId, editingReturn?.account_id],
  );

  const initialDateTime = useMemo(
    () => parseLocalDateAndTime(editingReturn?.occurred_at),
    [editingReturn?.occurred_at],
  );

  const initialAllocState = useMemo(() => {
    if (!editingReturn) {
      return {
        mode: (defaultFocusId ? "focus" : "self") as AllocationMode,
        customAlloc: {} as Record<string, string>,
      };
    }
    const initialCustom: Record<string, string> = {};
    for (const a of editingReturn.allocations) {
      initialCustom[a.person_id] = String(a.amount);
    }
    if (editingReturn.allocations.length === 0) {
      return { mode: "self" as AllocationMode, customAlloc: initialCustom };
    }
    if (
      defaultFocusId &&
      editingReturn.allocations.length === 1 &&
      editingReturn.allocations[0].person_id === defaultFocusId
    ) {
      const cap = personCaps.find((p) => p.personId === defaultFocusId);
      const expected = roundCurrency(
        Math.min(Number(editingReturn.amount || 0), cap?.remainingShare ?? 0),
      );
      if (Math.abs(editingReturn.allocations[0].amount - expected) < 0.01) {
        return { mode: "focus" as AllocationMode, customAlloc: initialCustom };
      }
    }
    return { mode: "custom" as AllocationMode, customAlloc: initialCustom };
  }, [editingReturn, defaultFocusId, personCaps]);

  const [amountStr, setAmountStr] = useState(
    editingReturn ? String(editingReturn.amount) : "",
  );
  const [accountId, setAccountId] = useState(
    editingReturn?.account_id || target.accountId || activeAccounts[0]?.id || "",
  );
  const [dateIso, setDateIso] = useState(initialDateTime.dateIso);
  const [timeStr, setTimeStr] = useState(initialDateTime.timeStr);
  const [note, setNote] = useState(editingReturn?.note ?? "");
  const [mode, setMode] = useState<AllocationMode>(initialAllocState.mode);
  const [customAlloc, setCustomAlloc] = useState<Record<string, string>>(
    initialAllocState.customAlloc,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const numericAmount = roundCurrency(Number(amountStr) || 0);

  const computedAllocations = useMemo(() => {
    if (personCaps.length === 0 || numericAmount <= 0) return [];
    if (mode === "self") return [];
    if (mode === "focus" && defaultFocusId) {
      const cap = personCaps.find((p) => p.personId === defaultFocusId);
      const amt = Math.min(numericAmount, cap?.remainingShare ?? 0);
      return amt > 0 ? [{ personId: defaultFocusId, amount: roundCurrency(amt) }] : [];
    }
    if (mode === "equal") {
      // Split equally across tagged people + you (if you have a non-zero portion),
      // or across tagged people if shares equal the net order.
      const totalRemainingShares = personCaps.reduce(
        (s, p) => s + p.remainingShare,
        0,
      );
      const ownerRemainder = Math.max(0, maxRefundable - totalRemainingShares);
      const heads =
        ownerRemainder > 0.01 ? personCaps.length + 1 : personCaps.length;
      if (heads === 0) return [];
      const each = Math.floor((numericAmount / heads) * 100) / 100;
      return personCaps
        .map((p) => ({
          personId: p.personId,
          amount: roundCurrency(Math.min(each, p.remainingShare)),
        }))
        .filter((a) => a.amount > 0);
    }
    return personCaps
      .map((p) => ({
        personId: p.personId,
        amount: roundCurrency(Number(customAlloc[p.personId]) || 0),
      }))
      .filter((a) => a.amount > 0);
  }, [
    personCaps,
    numericAmount,
    mode,
    defaultFocusId,
    maxRefundable,
    customAlloc,
  ]);

  const allocSum = roundCurrency(
    computedAllocations.reduce((s, a) => s + a.amount, 0),
  );
  const selfReduction = Math.max(0, roundCurrency(numericAmount - allocSum));
  const focusCap = defaultFocusId
    ? personCaps.find((p) => p.personId === defaultFocusId)
    : undefined;
  const selectedAccount = activeAccounts.find((a) => a.id === accountId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (numericAmount <= 0) {
      setError("Enter a return amount greater than zero.");
      return;
    }
    if (numericAmount > maxRefundable + 0.004) {
      setError(`Max refundable amount is ${formatINR(maxRefundable)}.`);
      return;
    }
    if (allocSum > numericAmount + 0.004) {
      setError("Allocated amounts exceed the return total.");
      return;
    }
    for (const a of computedAllocations) {
      const cap = personCaps.find((p) => p.personId === a.personId);
      if (cap && a.amount > cap.remainingShare + 0.004) {
        setError(
          `${cap.name}'s reduction (${formatINR(a.amount)}) exceeds their remaining share (${formatINR(cap.remainingShare)}).`,
        );
        return;
      }
    }

    setPending(true);
    try {
      const res = editingReturn
        ? await updateReturnAction({
            returnId: editingReturn.id,
            accountId,
            amount: numericAmount,
            occurredAt: combineDateTime(dateIso, timeStr),
            note: note.trim() || undefined,
            allocations: computedAllocations,
          })
        : await recordReturnAction({
            transactionId: target.transactionId,
            accountId,
            amount: numericAmount,
            occurredAt: combineDateTime(dateIso, timeStr),
            note: note.trim() || undefined,
            allocations: computedAllocations,
          });
      if (!res.ok || !res.returnRecord) {
        setError(
          res.error ??
            (isEdit ? "Could not update return." : "Could not record return."),
        );
        return;
      }
      toast.success(
        isEdit
          ? `Updated return to ${formatINR(numericAmount)}`
          : `Recorded ${formatINR(numericAmount)} return`,
      );
      onSaved(res.returnRecord);
      onClose();
    } catch (err) {
      setError(
        extractErrorReason(
          err,
          isEdit ? "Could not update return." : "Could not record return.",
        ),
      );
    } finally {
      setPending(false);
    }
  }

  const beforeNet = editingReturn
    ? Math.max(0, roundCurrency(maxRefundable - Number(editingReturn.amount || 0)))
    : maxRefundable;
  const afterNet = Math.max(0, roundCurrency(maxRefundable - numericAmount));
  const accountDelta =
    editingReturn && accountId === editingReturn.account_id
      ? roundCurrency(numericAmount - Number(editingReturn.amount || 0))
      : numericAmount;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="font-heading text-lg font-semibold">
          {isEdit ? "Edit return / refund" : "Record return / refund"}
        </DialogTitle>
        <DialogDescription>
          {target.title} · Order {formatINR(target.originalAmount)}
          {alreadyReturned > 0
            ? ` (${formatINR(maxRefundable)} max${isEdit ? " for this return" : " left"})`
            : ""}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="ret-amount">Refund amount</Label>
          <button
            type="button"
            onClick={() => setAmountStr(String(maxRefundable))}
            className="text-xs font-medium text-primary hover:underline"
          >
            Full {formatINR(maxRefundable)}
          </button>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-input bg-card px-3 focus-within:ring-3 focus-within:ring-ring/50">
          <span className="font-heading text-xl font-semibold text-income">
            ₹
          </span>
          <input
            id="ret-amount"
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
          <Label htmlFor="ret-date">Return date</Label>
          <DatePicker
            id="ret-date"
            value={dateIso}
            max="2030-12-31"
            onChange={setDateIso}
            ariaLabel="Return date"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ret-time">Time</Label>
          <Input
            id="ret-time"
            type="time"
            value={timeStr}
            onChange={(e) => setTimeStr(e.target.value)}
            className="h-10 tabular-nums"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ret-account">Refunded to account</Label>
        <NativeSelect
          id="ret-account"
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
        >
          {activeAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      {personCaps.length > 0 ? (
        <div className="flex flex-col gap-2">
          <Label>Whose item was returned?</Label>
          <div className="flex flex-wrap gap-1.5">
            {focusCap ? (
              <button
                type="button"
                onClick={() => setMode("focus")}
                className={cn(
                  "press rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  mode === "focus"
                    ? "border-primary bg-primary/12 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {focusCap.name}&rsquo;s item
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setMode("self")}
              className={cn(
                "press rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                mode === "self"
                  ? "border-primary bg-primary/12 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              My own item
            </button>
            {personCaps.length > 1 || maxRefundable > (focusCap?.remainingShare ?? 0) ? (
              <button
                type="button"
                onClick={() => setMode("equal")}
                className={cn(
                  "press rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  mode === "equal"
                    ? "border-primary bg-primary/12 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                Split equally
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setMode("custom")}
              className={cn(
                "press rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                mode === "custom"
                  ? "border-primary bg-primary/12 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              Custom
            </button>
          </div>

          {mode === "custom" ? (
            <ul className="flex flex-col gap-1.5 rounded-xl border border-border bg-muted/30 p-2.5">
              {personCaps.map((p) => (
                <li key={p.personId} className="flex items-center gap-2">
                  <PersonAvatar name={p.name} seed={p.personId} size="xs" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-xs font-medium">
                      {p.name}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Max {formatINR(p.remainingShare)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg border border-input bg-background px-2">
                    <span className="text-xs text-muted-foreground">₹</span>
                    <input
                      inputMode="decimal"
                      placeholder="0"
                      aria-label={`${p.name} return allocation`}
                      value={customAlloc[p.personId] ?? ""}
                      onChange={(e) =>
                        setCustomAlloc((prev) => ({
                          ...prev,
                          [p.personId]: e.target.value.replace(/[^\d.]/g, ""),
                        }))
                      }
                      className="h-8 w-20 bg-transparent text-right text-xs font-medium tabular-nums outline-none"
                    />
                  </div>
                </li>
              ))}
              {numericAmount > 0 ? (
                <li className="pt-1 text-[11px] text-muted-foreground tabular-nums">
                  Your portion reduced by {formatINR(selfReduction)}
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ret-note">
          Item / note{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id="ret-note"
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Returned kurta, size mismatch…"
          className="h-10"
        />
      </div>

      {numericAmount > 0 ? (
        <div className="flex flex-col gap-1 rounded-xl border border-border bg-muted/40 p-3 text-xs tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Net order</span>
            <span className="font-medium">
              {formatINR(beforeNet)} → {formatINR(afterNet)}
            </span>
          </div>
          {selectedAccount ? (
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {selectedAccount.name} balance
              </span>
              <span
                className={cn(
                  "font-semibold",
                  accountDelta > 0
                    ? "text-income"
                    : accountDelta < 0
                      ? "text-expense"
                      : "text-muted-foreground",
                )}
              >
                {accountDelta > 0
                  ? `+${formatINR(accountDelta)}`
                  : accountDelta < 0
                    ? `−${formatINR(Math.abs(accountDelta))}`
                    : "No change"}
              </span>
            </div>
          ) : null}
          {computedAllocations.map((a) => {
            const cap = personCaps.find((p) => p.personId === a.personId);
            if (!cap) return null;
            const prevAlloc =
              editingReturn?.allocations.find((x) => x.person_id === a.personId)
                ?.amount ?? 0;
            return (
              <div key={a.personId} className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  {cap.name}&rsquo;s share
                </span>
                <span className="font-medium">
                  {formatINR(Math.max(0, cap.remainingShare - prevAlloc))} →{" "}
                  {formatINR(Math.max(0, cap.remainingShare - a.amount))}
                </span>
              </div>
            );
          })}
        </div>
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
            <RotateCcw className="size-4" aria-hidden="true" />
          )}
          {pending ? "Saving…" : isEdit ? "Save changes" : "Save return"}
        </Button>
      </div>
    </form>
  );
}
