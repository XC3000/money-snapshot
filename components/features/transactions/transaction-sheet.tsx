"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteTransactionAction,
  restoreTransactionAction,
  saveTransactionAction,
} from "@/lib/actions/transactions";
import { formatINR } from "@/lib/format/currency";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import type { TransactionKind, TransactionRecord } from "@/lib/types/finance";
import { saveTransactionSchema } from "@/lib/validation/transactions";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { NativeSelect, Segmented } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useQuickAdd } from "./quick-add-provider";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function GlobalTransactionSheet() {
  const { isOpen, close, editing, defaultKind } = useQuickAdd();

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
      <SheetContent open={isOpen} side="right" className="gap-0">
        {isOpen ? (
          <TransactionForm
            key={editing?.id ?? `new-${defaultKind}`}
            editing={editing}
            defaultKind={defaultKind}
            onDone={close}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function TransactionForm({
  editing,
  defaultKind,
  onDone,
}: {
  editing: TransactionRecord | null;
  defaultKind: TransactionKind;
  onDone: () => void;
}) {
  const router = useRouter();
  const {
    accounts,
    categories,
    addCategoryLocal,
    emitTransactionEvent,
  } = useQuickAdd();

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived || a.id === editing?.account_id),
    [accounts, editing?.account_id],
  );

  const [kind, setKind] = useState<TransactionKind>(
    editing?.kind ?? defaultKind,
  );
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [occurredOn, setOccurredOn] = useState(editing?.occurred_on ?? "");
  const [accountId, setAccountId] = useState(
    editing?.account_id ?? activeAccounts[0]?.id ?? "",
  );
  const [transferAccountId, setTransferAccountId] = useState(
    editing?.transfer_account_id ?? activeAccounts[1]?.id ?? "",
  );
  const [categoryId, setCategoryId] = useState<string>(
    editing?.category_id ?? "",
  );
  const [customCategory, setCustomCategory] = useState("");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    setOccurredOn((prev) => prev || todayISO());
  }, []);

  useEffect(() => {
    if (!accountId && activeAccounts[0]?.id) {
      setAccountId(activeAccounts[0].id);
    }
    if (!transferAccountId && activeAccounts[1]?.id) {
      setTransferAccountId(activeAccounts[1].id);
    }
  }, [accountId, transferAccountId, activeAccounts]);

  const kindCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.kind === (kind === "income" ? "income" : "expense"),
      ),
    [categories, kind],
  );

  const trimmedCustom = customCategory.trim();
  const matchingPreset = useMemo(() => {
    if (!trimmedCustom) return null;
    return (
      kindCategories.find(
        (c) => c.name.trim().toLowerCase() === trimmedCustom.toLowerCase(),
      ) ?? null
    );
  }, [kindCategories, trimmedCustom]);

  const effectiveCategoryId = matchingPreset
    ? matchingPreset.id
    : trimmedCustom
      ? ""
      : kindCategories.some((c) => c.id === categoryId)
        ? categoryId
        : (kindCategories[0]?.id ?? "");

  const willCreateNewCategory =
    kind !== "transfer" && trimmedCustom.length > 0 && !matchingPreset;

  const accent =
    kind === "income"
      ? "text-income"
      : kind === "transfer"
        ? "text-chart-4"
        : "text-expense";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (activeAccounts.length === 0) {
      setError("Create an account first before recording a transaction.");
      return;
    }

    const payload = {
      id: editing?.id,
      kind,
      amount: Number(amount),
      occurredOn: occurredOn || todayISO(),
      accountId,
      transferAccountId: kind === "transfer" ? transferAccountId : null,
      categoryId:
        kind === "transfer" ? null : effectiveCategoryId || null,
      customCategoryName: willCreateNewCategory ? trimmedCustom : undefined,
      title: title.trim(),
      description: description.trim(),
    };

    const parsed = saveTransactionSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check transaction details.");
      return;
    }

    const tempId = editing?.id ?? `temp-${Date.now()}`;
    const optimisticTx: TransactionRecord = {
      id: tempId,
      account_id: parsed.data.accountId,
      category_id:
        parsed.data.kind === "transfer"
          ? null
          : (parsed.data.categoryId ?? null),
      kind: parsed.data.kind,
      amount: Math.round(parsed.data.amount * 100) / 100,
      occurred_on: parsed.data.occurredOn,
      title:
        parsed.data.title ||
        (willCreateNewCategory ? trimmedCustom : null),
      description: parsed.data.description || null,
      transfer_account_id:
        parsed.data.kind === "transfer"
          ? (parsed.data.transferAccountId ?? null)
          : null,
      created_at: editing?.created_at ?? new Date().toISOString(),
    };

    emitTransactionEvent({
      type: "upsert_optimistic",
      tempId,
      transaction: optimisticTx,
    });

    setIsPending(true);
    try {
      const result = await saveTransactionAction(parsed.data);
      if (!result.ok || !result.transaction) {
        emitTransactionEvent({
          type: "rollback",
          tempId,
          transaction: optimisticTx,
        });
        const msg = result.error ?? "Could not save transaction.";
        setError(msg);
        toast.error(msg);
        return;
      }

      if (result.createdCategory) {
        addCategoryLocal(result.createdCategory);
      }

      emitTransactionEvent({
        type: "commit",
        tempId,
        transaction: result.transaction,
      });

      const kindLabel =
        result.transaction.kind === "income"
          ? "Income"
          : result.transaction.kind === "transfer"
            ? "Transfer"
            : "Expense";

      toast.success(
        result.createdCategory
          ? `${kindLabel} of ${formatINR(result.transaction.amount)} added · Created "${result.createdCategory.name}"`
          : editing
            ? "Transaction updated"
            : `${kindLabel} of ${formatINR(result.transaction.amount)} added`,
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

  async function handleDelete() {
    if (!editing) return;
    const deletedTx = editing;
    emitTransactionEvent({ type: "delete", transaction: deletedTx });
    onDone();

    const res = await deleteTransactionAction(deletedTx.id);
    if (!res.ok) {
      emitTransactionEvent({ type: "restore", transaction: deletedTx });
      toast.error(res.error ?? "Could not delete transaction.");
      return;
    }

    router.refresh();
    toast("Transaction deleted", {
      duration: 5000,
      action: {
        label: "Undo",
        onClick: async () => {
          const restored = await restoreTransactionAction(deletedTx);
          if (restored.ok && restored.transaction) {
            emitTransactionEvent({
              type: "restore",
              transaction: restored.transaction,
            });
            toast.success("Transaction restored");
            router.refresh();
          } else {
            toast.error(restored.error ?? "Could not restore transaction.");
          }
        },
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex h-full flex-col">
      <SheetHeader className="border-b border-border">
        <SheetTitle className="font-heading text-lg font-semibold">
          {editing ? "Edit transaction" : "Add transaction"}
        </SheetTitle>
        <SheetDescription>
          Press N anywhere to open this quickly.
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
        <Segmented<TransactionKind>
          label="Transaction type"
          value={kind}
          onChange={setKind}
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
            {
              value: "transfer",
              label: (
                <>
                  <ArrowLeftRight className="size-4" aria-hidden="true" />
                  Transfer
                </>
              ),
              activeClass:
                "bg-chart-4 text-primary-foreground dark:text-background shadow-sm",
            },
          ]}
        />

        <div className="flex flex-col gap-2">
          <Label htmlFor="tx-amount">Amount</Label>
          <div className="flex items-center gap-2 rounded-xl border border-input bg-card px-4 focus-within:ring-3 focus-within:ring-ring/50">
            <span
              className={`font-heading text-3xl font-semibold ${accent}`}
              aria-hidden="true"
            >
              ₹
            </span>
            <input
              id="tx-amount"
              autoFocus
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) =>
                setAmount(e.target.value.replace(/[^\d.]/g, ""))
              }
              className={`h-16 w-full bg-transparent font-heading text-3xl font-semibold tabular-nums outline-none placeholder:text-muted-foreground/50 ${accent}`}
            />
          </div>
        </div>

        {activeAccounts.length === 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/40 p-3 text-sm">
            <span className="text-muted-foreground">
              Add an account first to record transactions.
            </span>
            <Link
              href="/accounts"
              onClick={onDone}
              className="shrink-0 font-medium text-primary hover:underline"
            >
              Add account
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="tx-date">Date</Label>
              <DatePicker
                id="tx-date"
                value={occurredOn}
                max="2030-12-31"
                onChange={setOccurredOn}
                ariaLabel="Transaction date"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="tx-account">
                {kind === "transfer" ? "From" : "Account"}
              </Label>
              <NativeSelect
                id="tx-account"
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
          </div>
        )}

        {kind === "transfer" ? (
          activeAccounts.length > 0 ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="tx-to">To account</Label>
              <NativeSelect
                id="tx-to"
                value={transferAccountId}
                onChange={(e) => setTransferAccountId(e.target.value)}
              >
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : null
        ) : (
          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-1 text-sm font-medium">Category</legend>
            <div className="flex flex-wrap gap-2">
              {kindCategories.map((c, idx) => {
                const active = c.id === effectiveCategoryId;
                const dotColor = resolveCategoryColor(c.color, c.icon, idx);
                const CatIcon = getCategoryIcon(c.icon);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCategoryId(c.id);
                      setCustomCategory("");
                    }}
                    className="press flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:border-transparent aria-pressed:text-foreground"
                    style={
                      active
                        ? {
                            background: `color-mix(in oklch, ${dotColor} 28%, transparent)`,
                          }
                        : undefined
                    }
                  >
                    <CatIcon
                      className="size-3.5 shrink-0"
                      style={{ color: dotColor }}
                      aria-hidden="true"
                    />
                    {c.name}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-1.5 pt-1">
              <Label
                htmlFor="tx-custom-cat"
                className="text-xs text-muted-foreground"
              >
                Or type a custom category
              </Label>
              <div className="relative">
                <Input
                  id="tx-custom-cat"
                  value={customCategory}
                  maxLength={30}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="e.g. Coffee, Pet Care, Side Hustle…"
                  className="h-10 pr-9"
                />
                <Plus
                  className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
              {willCreateNewCategory ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  Will auto-add &ldquo;{trimmedCustom}&rdquo; as a new{" "}
                  {kind === "income" ? "income" : "expense"} category
                </p>
              ) : matchingPreset ? (
                <p className="text-xs text-muted-foreground">
                  Matches preset category &ldquo;{matchingPreset.name}&rdquo;
                </p>
              ) : null}
            </div>
          </fieldset>
        )}

        <div className="flex flex-col gap-2">
          <Label htmlFor="tx-title">Title</Label>
          <Input
            id="tx-title"
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Swiggy dinner, metro recharge…"
            className="h-10"
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="tx-description">
            Description{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Textarea
            id="tx-description"
            value={description}
            maxLength={500}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Extra context, items, split info, UPI ref…"
            rows={3}
          />
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-2 border-t border-border p-4">
        {editing ? (
          <Button
            type="button"
            variant="destructive"
            size="lg"
            disabled={isPending}
            className="press h-10"
            onClick={handleDelete}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Delete
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="gold"
          size="lg"
          disabled={isPending || activeAccounts.length === 0}
          className="press h-10 flex-1"
        >
          {isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          {editing ? "Save changes" : "Add transaction"}
        </Button>
      </div>
    </form>
  );
}
