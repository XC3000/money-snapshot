"use client";

import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "cn";
import {
  VAULT_PRESS_SPRING,
  VAULT_REDUCED_TRANSITION,
  VAULT_SHEET_SPRING,
} from "@/lib/motion";
import type { TransactionType } from "@/components/ui/transaction-row";

export interface NewTransactionPayload {
  amount: number;
  type: TransactionType;
  category: string;
  date: string;
  note: string;
}

interface AddTransactionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave?: (payload: NewTransactionPayload) => Promise<void> | void;
  categories?: string[];
}

const DEFAULT_CATEGORIES = [
  "Food",
  "Transport",
  "Bills",
  "Shopping",
  "Salary",
  "Investments",
];

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Vault bottom sheet built on Base UI Dialog with a spring slide-up,
 * centered Instrument Serif amount entry, and a single gold Save action.
 */
export function AddTransactionSheet({
  open,
  onOpenChange,
  onSave,
  categories = DEFAULT_CATEGORIES,
}: AddTransactionSheetProps) {
  const prefersReducedMotion = useReducedMotion();
  const [amountInput, setAmountInput] = useState("");
  const [type, setType] = useState<TransactionType>("expense");
  const [category, setCategory] = useState(categories[0] ?? "Food");
  const [date, setDate] = useState(todayISO);
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const parsedAmount = Number.parseFloat(amountInput);
  const canSave = Number.isFinite(parsedAmount) && parsedAmount > 0 && !isSaving;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;

    setIsSaving(true);
    try {
      await onSave?.({
        amount: parsedAmount,
        type,
        category,
        date,
        note: note.trim(),
      });
      setAmountInput("");
      setNote("");
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <Dialog.Portal keepMounted>
            <Dialog.Backdrop
              render={
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={VAULT_REDUCED_TRANSITION}
                  className="fixed inset-0 z-50 bg-[rgb(11_11_13/0.4)] backdrop-blur-sm"
                />
              }
            />

            <Dialog.Popup
              render={
                <motion.div
                  initial={
                    prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: "100%" }
                  }
                  animate={
                    prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
                  }
                  exit={
                    prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: "100%" }
                  }
                  transition={
                    prefersReducedMotion
                      ? VAULT_REDUCED_TRANSITION
                      : VAULT_SHEET_SPRING
                  }
                  className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md rounded-t-[var(--radius-card)] border-t border-line bg-surface-1 p-6 pb-8 outline-none"
                />
              }
            >
              <div className="mb-4 flex items-center justify-between">
                <Dialog.Title className="vault-label">
                  New Transaction
                </Dialog.Title>
                <Dialog.Close
                  aria-label="Close add transaction sheet"
                  className="flex size-9 items-center justify-center rounded-full bg-surface-3 text-ink-2 transition-colors hover:text-ink"
                >
                  <X className="size-4" aria-hidden="true" />
                </Dialog.Close>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex items-center justify-center gap-1 py-2">
                  <span className="font-display text-[40px] leading-[48px] text-ink-2">
                    ₹
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    aria-label="Transaction amount in INR"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    autoFocus
                    className="w-48 bg-transparent text-center font-display text-[56px] leading-[60px] text-ink tabular-nums placeholder:text-ink-3 focus:outline-none"
                  />
                </div>

                <div
                  role="radiogroup"
                  aria-label="Transaction type"
                  className="grid grid-cols-2 gap-2 rounded-[var(--radius-btn)] bg-surface-2 p-1"
                >
                  {(["expense", "income"] as const).map((option) => {
                    const active = type === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setType(option)}
                        className={cn(
                          "rounded-[12px] py-2 text-sm font-medium capitalize transition-colors",
                          active
                            ? "raised text-ink"
                            : "text-ink-2 hover:text-ink",
                        )}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-2">
                  <span className="vault-label">Category</span>
                  <div className="flex flex-wrap gap-2">
                    {categories.map((item) => {
                      const active = category === item;
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setCategory(item)}
                          aria-pressed={active}
                          className={cn(
                            "rounded-[var(--radius-chip)] border px-3.5 py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "border-gold/60 bg-gold-soft text-ink"
                              : "border-line bg-surface-3 text-ink-2 hover:text-ink",
                          )}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="vault-label">Date</span>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="h-11 rounded-[var(--radius-btn)] border border-line bg-surface-3 px-3 text-sm text-ink num"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="vault-label">Note</span>
                    <input
                      type="text"
                      placeholder="Coffee, rent..."
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="h-11 rounded-[var(--radius-btn)] border border-line bg-surface-3 px-3 text-sm text-ink placeholder:text-ink-3"
                    />
                  </label>
                </div>

                <motion.button
                  type="submit"
                  disabled={!canSave}
                  whileTap={
                    canSave && !prefersReducedMotion
                      ? { scale: 0.97 }
                      : undefined
                  }
                  transition={
                    prefersReducedMotion
                      ? VAULT_REDUCED_TRANSITION
                      : VAULT_PRESS_SPRING
                  }
                  className="mt-2 h-12 w-full rounded-[var(--radius-btn)] bg-gold text-[15px] font-medium text-primary-foreground transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isSaving ? "Saving..." : "Save transaction"}
                </motion.button>
              </form>
            </Dialog.Popup>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
