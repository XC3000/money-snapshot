"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowUpRight,
  CalendarDays,
  FileText,
  Landmark,
  Loader2,
  Plus,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { saveTransactionAction } from "@/lib/actions/transactions";
import { formatINR } from "@/lib/format/currency";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import {
  buildTransactionNote,
  filterExpenseCategories,
  getActiveHashtagQuery,
  parseQuickExpense,
} from "@/lib/parsers/quick-expense";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { saveTransactionSchema } from "@/lib/validation/transactions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useQuickAdd } from "./quick-add-provider";

const SAMPLE_INPUTS = [
  "450 today #Food Swiggy dinner",
  "1200 yesterday groceries Weekly veggies // bigbasket",
  "500 date 19052000 #Transport Metro card",
] as const;

export function QuickExpenseModal() {
  const { isQuickExpenseOpen, closeQuickExpense } = useQuickAdd();

  return (
    <Dialog
      open={isQuickExpenseOpen}
      onOpenChange={(open) => !open && closeQuickExpense()}
    >
      <DialogContent
        open={isQuickExpenseOpen}
        closeLabel="Close quick expense"
        className="top-4 max-h-[calc(100dvh-2rem)] max-w-lg translate-y-0 overflow-y-auto p-5 sm:top-1/2 sm:-translate-y-1/2 sm:p-6"
      >
        {isQuickExpenseOpen ? (
          <QuickExpenseForm onDone={closeQuickExpense} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function QuickExpenseForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const { accounts, categories, emitTransactionEvent } = useQuickAdd();

  const inputRef = useRef<HTMLInputElement>(null);
  const [rawInput, setRawInput] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [dismissedHashStart, setDismissedHashStart] = useState<number | null>(
    null,
  );
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [showNotesField, setShowNotesField] = useState(false);
  const [extraNotes, setExtraNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived),
    [accounts],
  );
  const defaultAccount = activeAccounts[0] ?? null;

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === "expense"),
    [categories],
  );

  const parsed = useMemo(
    () => parseQuickExpense(rawInput, expenseCategories),
    [rawInput, expenseCategories],
  );

  const activeHashtag = useMemo(
    () => getActiveHashtagQuery(rawInput, cursorPos),
    [rawInput, cursorPos],
  );

  const hashtagSuggestions = useMemo(() => {
    if (!activeHashtag) return [];
    if (dismissedHashStart === activeHashtag.start) return [];
    return filterExpenseCategories(activeHashtag.query, expenseCategories);
  }, [activeHashtag, dismissedHashStart, expenseCategories]);

  const showAutocomplete = hashtagSuggestions.length > 0;
  const safeHighlightIdx =
    hashtagSuggestions.length > 0
      ? highlightedIdx % hashtagSuggestions.length
      : 0;

  const combinedNote = useMemo(
    () =>
      buildTransactionNote(
        parsed.description,
        parsed.inlineNotes,
        extraNotes,
      ),
    [parsed.description, parsed.inlineNotes, extraNotes],
  );

  function syncCursorFromElement(el: HTMLInputElement | null) {
    if (!el) return;
    setCursorPos(el.selectionStart ?? el.value.length);
  }

  function focusAndSetCaret(nextValue: string, nextCaret: number) {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
      setCursorPos(nextCaret);
    });
  }

  function applyHashtagCategory(category: CategoryRecord) {
    const tagText = `#${category.name} `;
    if (activeHashtag) {
      const before = rawInput.slice(0, activeHashtag.start);
      const after = rawInput.slice(activeHashtag.end).replace(/^\s+/, "");
      const next = `${before}${tagText}${after}`;
      const caret = before.length + tagText.length;
      setRawInput(next);
      setDismissedHashStart(null);
      setHighlightedIdx(0);
      focusAndSetCaret(next, caret);
      return;
    }

    const needsSpace = rawInput.length > 0 && !/\s$/.test(rawInput);
    const next = `${rawInput}${needsSpace ? " " : ""}${tagText}`;
    setRawInput(next);
    setDismissedHashStart(null);
    setHighlightedIdx(0);
    focusAndSetCaret(next, next.length);
  }

  function applySample(sample: string) {
    setRawInput(sample);
    setDismissedHashStart(null);
    setError(null);
    focusAndSetCaret(sample, sample.length);
  }

  function handleInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!showAutocomplete) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIdx((idx) => (idx + 1) % hashtagSuggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIdx(
        (idx) =>
          (idx - 1 + hashtagSuggestions.length) % hashtagSuggestions.length,
      );
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const chosen = hashtagSuggestions[safeHighlightIdx];
      if (chosen) applyHashtagCategory(chosen);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (activeHashtag) {
        setDismissedHashStart(activeHashtag.start);
      }
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!defaultAccount) {
      setError("Create an account first before recording an expense.");
      return;
    }

    if (!parsed.amount) {
      setError("Include an expense amount, e.g. 450 today #Food Swiggy.");
      return;
    }

    const payload = {
      kind: "expense" as const,
      amount: parsed.amount,
      occurredOn: parsed.occurredOn,
      accountId: defaultAccount.id,
      transferAccountId: null,
      categoryId: parsed.category?.id ?? null,
      title: combinedNote,
      description: "",
    };

    const validated = saveTransactionSchema.safeParse(payload);
    if (!validated.success) {
      setError(
        validated.error.issues[0]?.message ?? "Check your quick expense input.",
      );
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const optimisticTx: TransactionRecord = {
      id: tempId,
      account_id: validated.data.accountId,
      category_id: validated.data.categoryId ?? null,
      kind: "expense",
      amount: Math.round(validated.data.amount * 100) / 100,
      occurred_on: validated.data.occurredOn,
      title: validated.data.title?.trim() ? validated.data.title.trim() : null,
      description: validated.data.description?.trim()
        ? validated.data.description.trim()
        : null,
      transfer_account_id: null,
      created_at: new Date().toISOString(),
    };

    emitTransactionEvent({
      type: "upsert_optimistic",
      tempId,
      transaction: optimisticTx,
    });

    setIsPending(true);
    try {
      const result = await saveTransactionAction(validated.data);
      if (!result.ok || !result.transaction) {
        emitTransactionEvent({
          type: "rollback",
          tempId,
          transaction: optimisticTx,
        });
        const msg = result.error ?? "Could not save expense.";
        setError(msg);
        toast.error(msg);
        return;
      }

      emitTransactionEvent({
        type: "commit",
        tempId,
        transaction: result.transaction,
      });

      toast.success(
        `Expense of ${formatINR(result.transaction.amount)} added`,
      );
      onDone();
      router.refresh();
    } catch {
      emitTransactionEvent({
        type: "rollback",
        tempId,
        transaction: optimisticTx,
      });
      const msg = "Something went wrong while saving.";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsPending(false);
    }
  }

  const resolvedCatIndex = parsed.category
    ? Math.max(
        0,
        categories.findIndex((c) => c.id === parsed.category?.id),
      )
    : 0;
  const resolvedCatColor = resolveCategoryColor(
    parsed.category?.color,
    parsed.category?.icon,
    resolvedCatIndex,
  );
  const ResolvedCatIcon = getCategoryIcon(parsed.category?.icon);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-expense/12 px-2.5 py-0.5 text-xs font-semibold text-expense">
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
            Expense only
          </span>
          <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
            Press <kbd className="rounded bg-muted px-1.5 py-0.5">Q</kbd>
          </span>
        </div>
        <DialogTitle className="font-heading text-xl font-semibold">
          Quick expense
        </DialogTitle>
        <DialogDescription className="text-xs sm:text-sm">
          Type amount, date (<code className="font-mono">today</code>,{" "}
          <code className="font-mono">yesterday</code>,{" "}
          <code className="font-mono">date 19052000</code>),{" "}
          <code className="font-mono">#category</code>, and description.
        </DialogDescription>
      </DialogHeader>

      {!defaultAccount ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/40 p-3 text-sm">
          <span className="text-muted-foreground">
            Add an account first to record expenses.
          </span>
          <Link
            href="/accounts"
            onClick={onDone}
            className="shrink-0 font-medium text-primary hover:underline"
          >
            Add account
          </Link>
        </div>
      ) : null}

      {/* Main Todoist-style input + #hashtag autocomplete */}
      <div className="relative flex flex-col gap-1.5">
        <Label htmlFor="quick-expense-input" className="sr-only">
          Quick expense description
        </Label>
        <div className="relative flex items-center">
          <Zap
            className="pointer-events-none absolute left-3.5 size-4 text-expense"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            id="quick-expense-input"
            type="text"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={rawInput}
            placeholder="450 today #Food Swiggy dinner"
            onChange={(e) => {
              setRawInput(e.target.value);
              setCursorPos(e.target.selectionStart ?? e.target.value.length);
              setDismissedHashStart(null);
              setHighlightedIdx(0);
              setError(null);
            }}
            onClick={(e) => syncCursorFromElement(e.currentTarget)}
            onKeyUp={(e) => syncCursorFromElement(e.currentTarget)}
            onSelect={(e) => syncCursorFromElement(e.currentTarget)}
            onKeyDown={handleInputKeyDown}
            className="h-12 w-full rounded-xl border border-input bg-background pr-3.5 pl-10 text-base text-foreground placeholder:text-muted-foreground/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          />
        </div>

        {showAutocomplete ? (
          <div
            role="listbox"
            aria-label="Expense categories"
            className="absolute top-full right-0 left-0 z-20 mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
          >
            {hashtagSuggestions.map((cat, index) => {
              const catIndex = Math.max(
                0,
                categories.findIndex((c) => c.id === cat.id),
              );
              const dotColor = resolveCategoryColor(
                cat.color,
                cat.icon,
                catIndex,
              );
              const Icon = getCategoryIcon(cat.icon);
              const isActive = index === safeHighlightIdx;

              return (
                <button
                  key={cat.id}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyHashtagCategory(cat)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                    isActive
                      ? "bg-secondary text-secondary-foreground"
                      : "hover:bg-muted",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="flex size-6 items-center justify-center rounded-md"
                      style={{
                        background: `color-mix(in oklch, ${dotColor} 22%, transparent)`,
                        color: dotColor,
                      }}
                    >
                      <Icon className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="font-medium">{cat.name}</span>
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    #{cat.name.split(" ")[0].toLowerCase()}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Live parsed preview */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-muted/35 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center rounded-lg px-2.5 py-1 font-heading text-sm font-semibold tabular-nums",
              parsed.amount
                ? "bg-expense/12 text-expense"
                : "bg-muted text-muted-foreground",
            )}
          >
            {parsed.amount ? formatINR(parsed.amount) : "₹0.00"}
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground">
            <CalendarDays
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            {parsed.dateLabel}
          </span>

          {parsed.category ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground">
              <ResolvedCatIcon
                className="size-3.5"
                style={{ color: resolvedCatColor }}
                aria-hidden="true"
              />
              {parsed.category.name}
              {parsed.categoryMatchType === "fallback" ? (
                <span className="text-muted-foreground">(default)</span>
              ) : null}
            </span>
          ) : null}

          {defaultAccount ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">
              <Landmark className="size-3.5" aria-hidden="true" />
              {defaultAccount.name}
            </span>
          ) : null}
        </div>

        <div className="flex items-start justify-between gap-2 text-xs">
          <span className="min-w-0 truncate text-muted-foreground">
            {combinedNote ? (
              <>
                <span className="font-medium text-foreground">Note:</span>{" "}
                {combinedNote}
              </>
            ) : (
              "Description & optional notes appear here"
            )}
          </span>

          {!showNotesField ? (
            <button
              type="button"
              onClick={() => setShowNotesField(true)}
              className="press inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
            >
              <Plus className="size-3" aria-hidden="true" />
              Add notes
            </button>
          ) : null}
        </div>

        {parsed.unmatchedHashtag ? (
          <p className="text-xs text-muted-foreground">
            No category matched{" "}
            <code className="font-mono">#{parsed.unmatchedHashtag}</code> —
            using {parsed.category?.name ?? "Other"}.
          </p>
        ) : null}
      </div>

      {/* Optional notes field */}
      {showNotesField ? (
        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="quick-expense-notes"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            <FileText className="size-3.5" aria-hidden="true" />
            Optional notes
          </Label>
          <Input
            id="quick-expense-notes"
            type="text"
            maxLength={140}
            value={extraNotes}
            onChange={(e) => setExtraNotes(e.target.value)}
            placeholder="Extra context (e.g. split with friends, UPI ref)..."
          />
        </div>
      ) : null}

      {/* Sample helper text & category tags */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-dashed border-border/80 bg-card/60 p-3">
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            Try an example (tap to fill)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_INPUTS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => applySample(sample)}
                className="press rounded-lg border border-border bg-muted/50 px-2 py-1 text-left font-mono text-[11px] text-foreground transition-colors hover:bg-muted"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        {expenseCategories.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              Category tags (or type <code className="font-mono">#</code>)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {expenseCategories.map((cat, idx) => {
                const dotColor = resolveCategoryColor(
                  cat.color,
                  cat.icon,
                  idx,
                );
                const selected = parsed.category?.id === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => applyHashtagCategory(cat)}
                    className={cn(
                      "press inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      selected
                        ? "border-primary bg-secondary text-secondary-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ background: dotColor }}
                      aria-hidden="true"
                    />
                    #{cat.name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onDone}
          disabled={isPending}
          className="h-10"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="gold"
          size="lg"
          disabled={isPending || !defaultAccount || !parsed.amount}
          className="h-10 flex-1"
        >
          {isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Zap className="size-4" aria-hidden="true" />
          )}
          Add expense
        </Button>
      </div>
    </form>
  );
}
