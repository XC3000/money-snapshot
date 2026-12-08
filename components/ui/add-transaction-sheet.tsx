"use client";

import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DatePicker } from "@/components/ui/date-picker";
import { Segmented } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
  "Food & Dining",
  "Groceries",
  "Transport",
  "Bills & Utilities",
  "Shopping",
  "Salary",
];

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function AddTransactionSheet({
  open,
  onOpenChange,
  onSave,
  categories = DEFAULT_CATEGORIES,
}: AddTransactionSheetProps) {
  const [amountInput, setAmountInput] = useState("");
  const [type, setType] = useState<TransactionType>("expense");
  const [category, setCategory] = useState(categories[0] ?? "Food & Dining");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDate((prev) => prev || todayISO());
  }, [open]);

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
        date: date || todayISO(),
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
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent open={open} side="right" className="gap-0">
        <form onSubmit={handleSubmit} className="flex h-full flex-col">
          <SheetHeader className="border-b border-border">
            <SheetTitle className="font-heading text-lg font-semibold">
              Add transaction
            </SheetTitle>
            <SheetDescription>
              Press N anywhere to open this quickly.
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
            <Segmented<TransactionType>
              label="Transaction type"
              value={type}
              onChange={setType}
              options={[
                {
                  value: "expense",
                  label: (
                    <>
                      <ArrowUpRight className="size-4" aria-hidden="true" />
                      Expense
                    </>
                  ),
                  activeClass:
                    "bg-expense text-primary-foreground dark:text-background shadow-sm",
                },
                {
                  value: "income",
                  label: (
                    <>
                      <ArrowDownLeft className="size-4" aria-hidden="true" />
                      Income
                    </>
                  ),
                  activeClass:
                    "bg-income text-primary-foreground dark:text-background shadow-sm",
                },
              ]}
            />

            <div className="flex items-center justify-center gap-1 rounded-2xl border border-border bg-muted/40 py-4">
              <span className="font-heading text-3xl text-muted-foreground">
                ₹
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="0"
                aria-label="Transaction amount in INR"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                autoFocus
                className="w-40 bg-transparent text-center font-heading text-4xl font-semibold text-foreground tabular-nums placeholder:text-muted-foreground/60 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label>Category</Label>
              <div className="flex flex-wrap gap-2">
                {categories.map((item) => (
                  <Chip
                    key={item}
                    selected={category === item}
                    onClick={() => setCategory(item)}
                  >
                    {item}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-date">Date</Label>
                <DatePicker
                  id="tx-date"
                  value={date}
                  onChange={setDate}
                  ariaLabel="Transaction date"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tx-note">Note</Label>
                <Input
                  id="tx-note"
                  type="text"
                  placeholder="Coffee, rent..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-border p-4">
            <Button
              type="submit"
              variant="gold"
              size="lg"
              disabled={!canSave}
              isLoading={isSaving}
              className="w-full"
            >
              Save transaction
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
