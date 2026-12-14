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
import { ArrowRight, Check, MessageCircle, Zap } from "lucide-react";
import { toast } from "sonner";
import { PENDING_IMPORT_STORAGE_KEY } from "@/components/features/bank-import/bank-import-view";
import { logFailedMutationAction } from "@/lib/actions/activity";
import { saveTransactionAction } from "@/lib/actions/transactions";
import { formatINR } from "@/lib/format/currency";
import { extractErrorDetails, extractErrorReason } from "@/lib/format/error";
import { resolveCategoryColor } from "@/lib/format/icons";
import { parseBankAlerts } from "@/lib/parsers/bank-alert";
import { describeDate, formatLocalISODate } from "@/lib/parsers/natural-date";
import {
  parseQuickExpense,
  toCategoryName,
  type ParsedQuickExpense,
} from "@/lib/parsers/quick-expense";
import { loadQuickAddMemory, recordQuickAddSave } from "@/lib/quick-add/memory";
import type { TransactionRecord } from "@/lib/types/finance";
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
import { Textarea } from "@/components/ui/textarea";
import { useQuickAdd, type QuickExpenseDefaults } from "../quick-add-provider";
import { ParsedPreview } from "./parsed-preview";
import { SmartInput, type SmartInputHandle } from "./smart-input";
import { SyntaxHelp } from "./syntax-help";
import type {
  AccountSource,
  CategorySource,
  DateSource,
  EffectiveQuickExpense,
  QuickExpenseOverrides,
} from "./types";

const TITLE_MAX = 120;

/** Signatures of what the typed text currently says for each overridable field. */
function baselines(p: ParsedQuickExpense) {
  return {
    date: p.date?.iso ?? null,
    category: `${p.categoryMatchType}:${p.category?.id ?? ""}:${p.unmatchedHashtag ?? ""}`,
    account: `${p.accountMatchType}:${p.account?.id ?? ""}:${p.unmatchedMention ?? ""}`,
  };
}
const DESCRIPTION_MAX = 500;

export function QuickExpenseModal() {
  const { isQuickExpenseOpen, closeQuickExpense, quickExpenseDefaults } =
    useQuickAdd();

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
          <QuickExpenseForm
            onDone={closeQuickExpense}
            defaults={quickExpenseDefaults}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function QuickExpenseForm({
  onDone,
  defaults,
}: {
  onDone: () => void;
  defaults: QuickExpenseDefaults;
}) {
  const {
    accounts,
    categories,
    addCategoryLocal,
    emitTransactionEvent,
    pushOptimisticActivity,
    resolveOptimisticActivity,
  } = useQuickAdd();

  const router = useRouter();
  const inputRef = useRef<SmartInputHandle>(null);
  const [rawInput, setRawInput] = useState("");
  const [pastedThread, setPastedThread] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<QuickExpenseOverrides>({});
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [helpPinned, setHelpPinned] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addedCount, setAddedCount] = useState(0);
  const [memory, setMemory] = useState(loadQuickAddMemory);
  const [isMac] = useState(
    () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform),
  );

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived),
    [accounts],
  );
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === "expense"),
    [categories],
  );

  const now = new Date();
  const todayIso = formatLocalISODate(now);

  const parsed = useMemo(
    () =>
      parseQuickExpense(rawInput, {
        categories: expenseCategories,
        accounts: activeAccounts,
        hints: memory.hints,
        defaultAccountId: memory.lastAccountId,
      }),
    [rawInput, expenseCategories, activeAccounts, memory],
  );

  const effective = useMemo<EffectiveQuickExpense>(() => {
    const ref = new Date();
    const contextDate =
      defaults.date && defaults.date <= todayIso ? defaults.date : undefined;

    let occurredOn: string;
    let dateSource: DateSource;
    const dateBase = baselines(parsed).date;
    const categoryBase = baselines(parsed).category;
    const accountBase = baselines(parsed).account;

    // An override only holds while the typed value it replaced is unchanged:
    // typing a new date / #tag / @mention after a manual pick means "use this instead".
    if (overrides.date && overrides.bases?.date === dateBase) {
      occurredOn = overrides.date;
      dateSource = "manual";
    } else if (parsed.dateMatched) {
      occurredOn = parsed.occurredOn;
      dateSource = "typed";
    } else if (contextDate) {
      occurredOn = contextDate;
      dateSource = "context";
    } else {
      occurredOn = todayIso;
      dateSource = "default";
    }

    const manualCategory =
      overrides.categoryId && overrides.bases?.category === categoryBase
        ? expenseCategories.find((c) => c.id === overrides.categoryId)
      : undefined;
    let category = parsed.category;
    let categorySource: CategorySource = parsed.categoryMatchType;
    let newCategoryName: string | null = null;
    if (manualCategory) {
      category = manualCategory;
      categorySource = "manual";
    } else if (parsed.unmatchedHashtag) {
      newCategoryName = toCategoryName(parsed.unmatchedHashtag);
      category = null;
      categorySource = "new";
    }

    const manualAccount =
      overrides.accountId && overrides.bases?.account === accountBase
        ? activeAccounts.find((a) => a.id === overrides.accountId)
      : undefined;
    const account = manualAccount ?? parsed.account;
    const accountSource: AccountSource = manualAccount
      ? "manual"
      : parsed.accountMatchType === "mention"
        ? "mention"
        : account && !account.is_default && account.id === memory.lastAccountId
          ? "remembered"
          : "default";

    const descriptionOverridden = overrides.description !== undefined;

    return {
      amount: parsed.amount,
      occurredOn,
      dateLabel: describeDate(occurredOn, ref),
      dateSource,
      date: parsed.date,
      isFutureDate: occurredOn > todayIso,
      category,
      categorySource,
      categoryMatchedBy: parsed.categoryMatchedBy,
      newCategoryName,
      account,
      accountSource,
      unmatchedMention: manualAccount ? null : parsed.unmatchedMention,
      title: parsed.title,
      description: descriptionOverridden
        ? (overrides.description ?? "")
        : parsed.description,
      descriptionOverridden,
    };
  }, [parsed, overrides, defaults.date, todayIso, expenseCategories, activeAccounts, memory.lastAccountId]);

  const categoryColor = useMemo(() => {
    if (!effective.category) return effective.newCategoryName ? "var(--primary)" : null;
    const idx = Math.max(0, categories.findIndex((c) => c.id === effective.category?.id));
    return resolveCategoryColor(effective.category.color, effective.category.icon, idx);
  }, [effective.category, effective.newCategoryName, categories]);

  // What (if anything) stops this from being saved — drives the button label.
  const blocker: string | null = !effective.account
    ? "Add an account first"
    : !effective.amount
      ? "Add an amount"
      : effective.isFutureDate
        ? "Date can’t be in the future"
        : effective.title.length > TITLE_MAX
          ? `Title is over ${TITLE_MAX} characters`
          : effective.description.length > DESCRIPTION_MAX
            ? `Description is over ${DESCRIPTION_MAX} characters`
            : !effective.category && !effective.newCategoryName
              ? "Pick a category"
              : null;

  const helpOpen = helpPinned ?? rawInput.trim().length === 0;

  const importSourceText = pastedThread ?? rawInput;
  const detectedImportRows = useMemo(() => {
    if (importSourceText.trim().length < 12) return [];
    return parseBankAlerts(importSourceText, {
      accounts: activeAccounts,
      categories,
      defaultAccountId: memory.lastAccountId,
    });
  }, [importSourceText, activeAccounts, categories, memory.lastAccountId]);

  const showImportHandoff =
    detectedImportRows.length >= 2 ||
    detectedImportRows.some((row) => row.sourceKind === "bank_alert");

  function openInMessageImport() {
    try {
      window.sessionStorage.setItem(
        PENDING_IMPORT_STORAGE_KEY,
        importSourceText,
      );
    } catch {
      // Ignore storage errors; user can still paste on /import.
    }
    onDone();
    router.push("/import");
  }

  function resetForNext() {
    setRawInput("");
    setPastedThread(null);
    // Keep the date & account the user pinned — batch entry is usually same-day, same-card.
    const empty = baselines(parseQuickExpense("", { categories: expenseCategories, accounts: activeAccounts, hints: memory.hints, defaultAccountId: memory.lastAccountId }));
    setOverrides((prev) => ({
      date: prev.date,
      accountId: prev.accountId,
      bases: { date: empty.date, account: empty.account },
    }));
    setDescriptionOpen(false);
    setError(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function save({ addAnother }: { addAnother: boolean }) {
    setError(null);
    if (blocker || !effective.account || !effective.amount) {
      setError(blocker ?? "Check your expense.");
      return;
    }

    const payload = {
      kind: "expense" as const,
      amount: effective.amount,
      occurredOn: effective.occurredOn,
      accountId: effective.account.id,
      transferAccountId: null,
      categoryId: effective.newCategoryName ? null : (effective.category?.id ?? null),
      customCategoryName: effective.newCategoryName ?? undefined,
      title: effective.title,
      description: effective.description,
    };

    const validated = saveTransactionSchema.safeParse(payload);
    if (!validated.success) {
      setError(validated.error.issues[0]?.message ?? "Check your expense.");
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
      title: validated.data.title?.trim() || null,
      description: validated.data.description?.trim() || null,
      transfer_account_id: null,
      created_at: new Date().toISOString(),
    };

    const activityKey = `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const label =
      effective.title || effective.newCategoryName || effective.category?.name || "Expense";

    emitTransactionEvent({ type: "upsert_optimistic", tempId, transaction: optimisticTx });
    pushOptimisticActivity({
      tempKey: activityKey,
      action: "transaction.created",
      entityType: "transaction",
      summary: `Added expense ${formatINR(optimisticTx.amount)} · ${label}`,
      details: {
        amount: optimisticTx.amount,
        kind: "expense",
        occurred_on: optimisticTx.occurred_on,
        title: optimisticTx.title,
      },
    });

    recordQuickAddSave({
      title: effective.title,
      categoryId: optimisticTx.category_id,
      accountId: optimisticTx.account_id,
      learnCategory: effective.categorySource !== "fallback",
    });
    setMemory(loadQuickAddMemory());

    toast.success(`${formatINR(optimisticTx.amount)} · ${label} added`, {
      description: describeDate(optimisticTx.occurred_on, new Date()),
    });

    if (addAnother) {
      setAddedCount((n) => n + 1);
      resetForNext();
    } else {
      onDone();
    }

    void (async () => {
      try {
        const result = await saveTransactionAction(validated.data);
        if (!result.ok || !result.transaction) {
          emitTransactionEvent({ type: "rollback", tempId, transaction: optimisticTx });
          const msg = result.error ?? "Could not save expense.";
          resolveOptimisticActivity(activityKey, {
            status: "failed",
            errorMessage: msg,
          });
          toast.error(`${msg} Changes were reverted.`);
          return;
        }

        emitTransactionEvent({ type: "commit", tempId, transaction: result.transaction });
        if (result.createdCategory) addCategoryLocal(result.createdCategory);
        resolveOptimisticActivity(activityKey, {
          status: "succeeded",
          entityId: result.transaction.id,
        });
      } catch (err) {
        emitTransactionEvent({ type: "rollback", tempId, transaction: optimisticTx });
        const msg = extractErrorReason(
          err,
          "Unexpected network or server failure while saving.",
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
          summary: `Failed to add expense ${formatINR(optimisticTx.amount)} · ${label}`,
          errorMessage: msg,
          details: {
            amount: optimisticTx.amount,
            kind: "expense",
            occurred_on: optimisticTx.occurred_on,
            ...errorDetails,
          },
        });
        toast.error(`${msg} Changes were reverted.`);
      }
    })();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void save({ addAnother: false });
  }

  function handleFormKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    // ⌘/Ctrl+Enter from anywhere in the form (e.g. the description) saves & adds another.
    if (e.defaultPrevented) return;
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void save({ addAnother: true });
    }
  }

  const modKey = isMac ? "⌘" : "Ctrl";

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={handleFormKeyDown}
      className="flex flex-col gap-3.5"
    >
      <DialogHeader>
        <div className="flex items-center gap-2">
          <DialogTitle className="font-heading text-xl font-semibold">
            Quick expense
          </DialogTitle>
          {addedCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-income/12 px-2 py-0.5 text-xs font-semibold text-income">
              <Check className="size-3" aria-hidden="true" />
              {addedCount} added
            </span>
          ) : (
            <kbd className="hidden rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground sm:inline">
              Q
            </kbd>
          )}
        </div>
        <DialogDescription className="text-xs sm:text-sm">
          One line: amount, when, what. We’ll work out the rest, and you can tap
          anything below to change it.
        </DialogDescription>
      </DialogHeader>

      {activeAccounts.length === 0 ? (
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

      <SmartInput
        ref={inputRef}
        value={rawInput}
        onValueChange={(next) => {
          setRawInput(next);
          if (!next.trim()) setPastedThread(null);
          setError(null);
        }}
        onMultiLinePaste={(text) => setPastedThread(text)}
        tokens={parsed.tokens}
        categoryColor={categoryColor}
        allCategories={categories}
        expenseCategories={expenseCategories}
        accounts={activeAccounts}
        onSubmit={(opts) => void save(opts)}
        invalid={Boolean(error)}
        describedBy={error ? "quick-expense-error" : undefined}
      />

      {showImportHandoff ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/8 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <MessageCircle
              className="size-3.5 shrink-0 text-primary"
              aria-hidden="true"
            />
            {detectedImportRows.length > 1
              ? `${detectedImportRows.length} messages detected in paste`
              : "Bank alert detected — import with card & payee details"}
          </span>
          <button
            type="button"
            onClick={openInMessageImport}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            Message Import
            <ArrowRight className="size-3" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <ParsedPreview
        value={effective}
        allCategories={categories}
        expenseCategories={expenseCategories}
        accounts={activeAccounts}
        todayIso={todayIso}
        descriptionOpen={descriptionOpen}
        onToggleDescription={() => setDescriptionOpen((o) => !o)}
        onPickDate={(iso) =>
          setOverrides((o) => ({ ...o, date: iso, bases: { ...o.bases, date: baselines(parsed).date } }))
        }
        onPickCategory={(id) =>
          setOverrides((o) => ({ ...o, categoryId: id, bases: { ...o.bases, category: baselines(parsed).category } }))
        }
        onPickAccount={(id) =>
          setOverrides((o) => ({ ...o, accountId: id, bases: { ...o.bases, account: baselines(parsed).account } }))
        }
      />

      {descriptionOpen ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="quick-expense-description" className="font-medium text-muted-foreground">
              Description
            </label>
            <span
              className={cn(
                "tabular-nums text-muted-foreground",
                effective.description.length > DESCRIPTION_MAX && "text-destructive",
              )}
            >
              {effective.description.length}/{DESCRIPTION_MAX}
            </span>
          </div>
          <Textarea
            id="quick-expense-description"
            autoFocus
            rows={3}
            value={effective.description}
            onChange={(e) =>
              setOverrides((o) => ({ ...o, description: e.target.value }))
            }
            placeholder="Who it was with, what it was for, a UPI ref…"
          />
          {!effective.descriptionOverridden ? (
            <p className="text-[11px] text-muted-foreground">
              Tip: anything after <code className="font-mono">{"//"}</code> in the main
              line lands here too.
            </p>
          ) : null}
        </div>
      ) : null}

      {effective.title.length > TITLE_MAX - 20 ? (
        <p
          className={cn(
            "text-xs tabular-nums",
            effective.title.length > TITLE_MAX ? "text-destructive" : "text-muted-foreground",
          )}
        >
          Title {effective.title.length}/{TITLE_MAX}. Put longer notes after{" "}
          <code className="font-mono">{"//"}</code>.
        </p>
      ) : null}

      <SyntaxHelp
        open={helpOpen}
        onOpenChange={setHelpPinned}
        onExample={(example) => {
          inputRef.current?.setValueAndFocus(example);
          setError(null);
        }}
      />

      {error ? (
        <p
          id="quick-expense-error"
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
          className="h-10"
        >
          {addedCount > 0 ? "Done" : "Cancel"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => void save({ addAnother: true })}
          disabled={Boolean(blocker)}
          className="hidden h-10 sm:inline-flex"
          title={`Save and add another (${modKey}+Enter)`}
        >
          Add another
          <kbd className="rounded bg-muted px-1 text-[10px] text-muted-foreground">
            {modKey}↵
          </kbd>
        </Button>
        <Button
          type="submit"
          variant="gold"
          size="lg"
          disabled={Boolean(blocker)}
          className="h-10 flex-1"
        >
          <Zap className="size-4" aria-hidden="true" />
          <span className="truncate">
            {blocker ?? `Add ${formatINR(effective.amount ?? 0)}`}
          </span>
        </Button>
      </div>
    </form>
  );
}
