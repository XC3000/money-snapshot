"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Pencil,
  RotateCcw,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { logFailedMutationAction } from "@/lib/actions/activity";
import {
  deleteSettlementAction,
} from "@/lib/actions/people";
import { saveTransactionAction } from "@/lib/actions/transactions";
import { getPersonShareBreakdown, returnedTotal } from "@/lib/analytics/spend";
import { formatINR } from "@/lib/format/currency";
import { extractErrorDetails, extractErrorReason } from "@/lib/format/error";
import type {
  TransactionKind,
  TransactionRecord,
  TransactionReturn,
  TransactionShareSettlement,
} from "@/lib/types/finance";
import { saveTransactionSchema } from "@/lib/validation/transactions";
import {
  DeleteReturnDialog,
  type DeleteReturnTarget,
} from "@/components/features/people/delete-return-dialog";
import { ReturnDialog, type ReturnDialogTarget } from "@/components/features/people/return-dialog";
import {
  SettleShareDialog,
  type SettleShareTarget,
} from "@/components/features/people/settle-share-dialog";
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
import { CategoryCombobox } from "./category-combobox";
import {
  PeopleSharePicker,
  type ShareDraft,
} from "./people-share-picker";
import { useQuickAdd } from "./quick-add-provider";
import { SPLIT_BUCKET_META } from "@/lib/analytics/budget-split";
import { useBudgetSplit } from "@/components/features/budget-split/budget-split-provider";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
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
    people,
    addCategoryLocal,
    emitTransactionEvent,
    requestDeleteTransaction,
    pushOptimisticActivity,
    resolveOptimisticActivity,
  } = useQuickAdd();
  const { getCategoryBucket } = useBudgetSplit();

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived || a.id === editing?.account_id),
    [accounts, editing?.account_id],
  );
  const defaultAccount = useMemo(
    () => activeAccounts.find((a) => a.is_default) ?? activeAccounts[0],
    [activeAccounts],
  );

  const [kind, setKind] = useState<TransactionKind>(
    editing?.kind ?? defaultKind,
  );
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [occurredOn, setOccurredOn] = useState(editing?.occurred_on ?? "");
  const [accountId, setAccountId] = useState(
    editing?.account_id ?? defaultAccount?.id ?? "",
  );
  const [transferAccountId, setTransferAccountId] = useState(
    editing?.transfer_account_id ??
      activeAccounts.find(
        (a) => a.id !== (editing?.account_id ?? defaultAccount?.id),
      )?.id ??
      "",
  );
  const [categoryId, setCategoryId] = useState<string>(
    editing?.category_id ?? "",
  );
  const [customCategory, setCustomCategory] = useState("");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [shares, setShares] = useState<ShareDraft[]>(
    () =>
      editing?.shares?.map((s) => ({
        personId: s.person_id,
        amount: String(s.share_amount),
      })) ?? [],
  );
  const [returns, setReturns] = useState<TransactionReturn[]>(
    () => editing?.returns ?? [],
  );
  const [settlements, setSettlements] = useState<TransactionShareSettlement[]>(
    () => editing?.settlements ?? [],
  );
  const [returnTarget, setReturnTarget] = useState<ReturnDialogTarget | null>(
    null,
  );
  const [deleteReturnTarget, setDeleteReturnTarget] =
    useState<DeleteReturnTarget | null>(null);
  const [settleTarget, setSettleTarget] = useState<SettleShareTarget | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOccurredOn((prev) => prev || todayISO());
  }, []);

  useEffect(() => {
    if (!accountId && defaultAccount?.id) {
      setAccountId(defaultAccount.id);
    }
    if (!transferAccountId) {
      const fallbackTo =
        activeAccounts.find((a) => a.id !== (accountId || defaultAccount?.id))
          ?.id ?? "";
      if (fallbackTo) {
        setTransferAccountId(fallbackTo);
      }
    }
  }, [accountId, transferAccountId, activeAccounts, defaultAccount]);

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
        : "";

  const willCreateNewCategory =
    kind !== "transfer" && trimmedCustom.length > 0 && !matchingPreset;

  function handleKindChange(nextKind: TransactionKind) {
    setKind(nextKind);
    if (nextKind === "transfer") return;
    const targetCategoryKind = nextKind === "income" ? "income" : "expense";
    const stillValid = categories.some(
      (c) => c.id === categoryId && c.kind === targetCategoryKind,
    );
    if (!stillValid) {
      setCategoryId("");
    }
  }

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
      shares:
        kind === "expense"
          ? shares.map((s) => ({
              personId: s.personId,
              shareAmount: Number(s.amount) || 0,
            }))
          : [],
    };

    const parsed = saveTransactionSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check transaction details.");
      return;
    }

    const existingReturned = returnedTotal({ kind, returns });
    if (kind === "expense" && parsed.data.amount < existingReturned) {
      setError(
        `Amount cannot be less than ${formatINR(existingReturned)} already recorded in returns.`,
      );
      return;
    }

    const previousTransaction = editing ?? undefined;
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
      shares:
        parsed.data.kind === "expense"
          ? (parsed.data.shares ?? []).map((s) => ({
              person_id: s.personId,
              share_amount: Math.round(s.shareAmount * 100) / 100,
              settled_at:
                editing?.shares?.find((e) => e.person_id === s.personId)
                  ?.settled_at ?? null,
            }))
          : [],
      returns: parsed.data.kind === "expense" ? returns : [],
      settlements: parsed.data.kind === "expense" ? settlements : [],
    };

    const kindLabel =
      parsed.data.kind === "income"
        ? "Income"
        : parsed.data.kind === "transfer"
          ? "Transfer"
          : "Expense";
    const summaryLabel = optimisticTx.title ? ` · ${optimisticTx.title}` : "";
    const activityKey = `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    emitTransactionEvent({
      type: "upsert_optimistic",
      tempId,
      transaction: optimisticTx,
      previousTransaction,
    });
    pushOptimisticActivity({
      tempKey: activityKey,
      action: editing ? "transaction.updated" : "transaction.created",
      entityType: "transaction",
      entityId: editing?.id ?? null,
      summary: `${editing ? "Updated" : "Added"} ${kindLabel.toLowerCase()} ${formatINR(optimisticTx.amount)}${summaryLabel}`,
      details: {
        amount: optimisticTx.amount,
        kind: optimisticTx.kind,
        occurred_on: optimisticTx.occurred_on,
        title: optimisticTx.title,
      },
    });

    toast.success(
      willCreateNewCategory
        ? `${kindLabel} of ${formatINR(optimisticTx.amount)} added · Adding "${trimmedCustom}"`
        : editing
          ? "Transaction updated"
          : `${kindLabel} of ${formatINR(optimisticTx.amount)} added`,
    );

    onDone();

    void (async () => {
      try {
        const result = await saveTransactionAction(parsed.data);
        if (!result.ok || !result.transaction) {
          emitTransactionEvent({
            type: "rollback",
            tempId,
            transaction: optimisticTx,
            previousTransaction,
          });
          const msg = result.error ?? "Could not save transaction.";
          resolveOptimisticActivity(activityKey, {
            status: "failed",
            errorMessage: msg,
          });
          toast.error(`${msg} Changes were reverted.`);
          return;
        }

        if (result.createdCategory) {
          addCategoryLocal(result.createdCategory);
        }
        if (result.sharesError) {
          toast.error(`Saved, but tagging people failed: ${result.sharesError}`);
        }

        emitTransactionEvent({
          type: "commit",
          tempId,
          transaction: result.transaction,
        });
        resolveOptimisticActivity(activityKey, {
          status: "succeeded",
          entityId: result.transaction.id,
        });
      } catch (err) {
        emitTransactionEvent({
          type: "rollback",
          tempId,
          transaction: optimisticTx,
          previousTransaction,
        });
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
          entityId: editing?.id ?? null,
          summary: `Failed to ${editing ? "update" : "add"} ${kindLabel.toLowerCase()} ${formatINR(optimisticTx.amount)}${summaryLabel}`,
          errorMessage: msg,
          details: {
            amount: optimisticTx.amount,
            kind: optimisticTx.kind,
            occurred_on: optimisticTx.occurred_on,
            ...errorDetails,
          },
        });
        toast.error(`${msg} Changes were reverted.`);
      }
    })();
  }

  function handleDelete() {
    if (!editing) return;
    requestDeleteTransaction(editing, () => onDone());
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
          onChange={handleKindChange}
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
                    {a.is_default ? " (Default)" : ""}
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
                    {a.is_default ? " (Default)" : ""}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : null
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="tx-category">Category</Label>
              {kind === "expense" && !trimmedCustom ? (
                (() => {
                  const selectedCat = kindCategories.find(
                    (c) => c.id === effectiveCategoryId,
                  );
                  if (!selectedCat) return null;
                  const bucket = getCategoryBucket(selectedCat);
                  const meta = SPLIT_BUCKET_META[bucket];
                  return (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      <span
                        className="size-2 rounded-full"
                        style={{ background: meta.cssVar }}
                        aria-hidden="true"
                      />
                      {meta.label}
                    </span>
                  );
                })()
              ) : null}
            </div>
            <CategoryCombobox
              id="tx-category"
              kind={kind === "income" ? "income" : "expense"}
              categories={kindCategories}
              selectedCategoryId={effectiveCategoryId}
              customCategoryName={customCategory}
              onChange={({
                categoryId: nextId,
                customCategoryName: nextCustom,
              }) => {
                setCategoryId(nextId);
                setCustomCategory(nextCustom);
              }}
            />
          </div>
        )}

        {kind === "expense" ? (
          <PeopleSharePicker
            total={Number(amount) || 0}
            value={shares}
            onChange={setShares}
          />
        ) : null}

        {editing && editing.kind === "expense" && kind === "expense" ? (
          (() => {
            const totalRet = returnedTotal({ kind: "expense", returns });
            const maxRet = Math.max(0, editing.amount - totalRet);
            const currentShares = editing.shares ?? [];
            const settleablePeople = currentShares
              .map((s) => {
                const p = people.find((person) => person.id === s.person_id);
                const bd = getPersonShareBreakdown(
                  { shares: currentShares, returns, settlements },
                  s.person_id,
                );
                return p && bd.remaining > 0 ? { person: p, breakdown: bd } : null;
              })
              .filter((x): x is NonNullable<typeof x> => x !== null);

            const emitChildChange = (
              nextReturns: TransactionReturn[],
              nextSettlements: TransactionShareSettlement[],
            ) => {
              emitTransactionEvent({
                type: "commit",
                transaction: {
                  ...editing,
                  returns: nextReturns,
                  settlements: nextSettlements,
                },
              });
              router.refresh();
            };

            return (
              <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-muted/35 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold text-foreground">
                      Returns &amp; settlements
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {totalRet > 0
                        ? `Order ${formatINR(editing.amount)} − ${formatINR(totalRet)} returned = ${formatINR(Math.max(0, editing.amount - totalRet))} net`
                        : "Track partial refunds or repayments with timestamps"}
                    </span>
                  </div>
                  {maxRet > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setReturnTarget({
                          transactionId: editing.id,
                          title: editing.title || "Expense",
                          originalAmount: editing.amount,
                          accountId: editing.account_id,
                          shares: currentShares,
                          returns,
                        })
                      }
                      className="press inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      <RotateCcw className="size-3" aria-hidden="true" />
                      Record return
                    </button>
                  ) : null}
                </div>

                {settleablePeople.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {settleablePeople.map(({ person: p, breakdown }) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setSettleTarget({
                            transactionId: editing.id,
                            title: editing.title || "Expense",
                            person: p,
                            originalShare: breakdown.originalShare,
                            returned: breakdown.returned,
                            netShare: breakdown.netShare,
                            settled: breakdown.settled,
                            remaining: breakdown.remaining,
                          })
                        }
                        className="press inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                      >
                        <Wallet className="size-3" aria-hidden="true" />
                        Settle {p.name} ({formatINR(breakdown.remaining)})
                      </button>
                    ))}
                  </div>
                ) : null}

                {returns.length > 0 || settlements.length > 0 ? (
                  <ul className="flex flex-col gap-1.5 border-t border-border/70 pt-2 text-xs">
                    {returns.map((ret) => {
                      const acc = accounts.find((a) => a.id === ret.account_id);
                      return (
                        <li
                          key={ret.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium">
                              Return −{formatINR(ret.amount)}
                              {acc ? ` → ${acc.name}` : ""}
                            </span>
                            <span className="truncate text-[11px] text-muted-foreground">
                              {formatTimestampShort(ret.occurred_at)}
                              {ret.note ? ` · ${ret.note}` : ""}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setReturnTarget({
                                  transactionId: editing.id,
                                  title: editing.title || "Expense",
                                  originalAmount: editing.amount,
                                  accountId: editing.account_id,
                                  shares: currentShares,
                                  returns,
                                  editingReturn: ret,
                                })
                              }
                              aria-label="Edit return"
                              className="press flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <Pencil className="size-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteReturnTarget({
                                  transactionId: editing.id,
                                  returnRecord: ret,
                                  title: editing.title || "Expense",
                                })
                              }
                              aria-label="Remove return"
                              className="press flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="size-3" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                    {settlements.map((s) => {
                      const p = people.find((person) => person.id === s.person_id);
                      return (
                        <li
                          key={s.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium text-income">
                              Paid {formatINR(s.amount)}
                              {p ? ` by ${p.name}` : ""}
                            </span>
                            <span className="truncate text-[11px] text-muted-foreground">
                              {formatTimestampShort(s.settled_at)}
                              {s.note ? ` · ${s.note}` : ""}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const prev = settlements;
                              const next = settlements.filter(
                                (item) => item.id !== s.id,
                              );
                              setSettlements(next);
                              const res = await deleteSettlementAction(s.id);
                              if (!res.ok) {
                                setSettlements(prev);
                                toast.error(
                                  res.error ?? "Could not remove settlement.",
                                );
                                return;
                              }
                              toast.success("Payment removed");
                              emitChildChange(returns, next);
                            }}
                            aria-label="Remove settlement"
                            className="press flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="size-3" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}

                <ReturnDialog
                  target={returnTarget}
                  onClose={() => setReturnTarget(null)}
                  onSaved={(record) => {
                    const exists = returns.some((r) => r.id === record.id);
                    const next = exists
                      ? returns.map((r) => (r.id === record.id ? record : r))
                      : [...returns, record];
                    setReturns(next);
                    emitChildChange(next, settlements);
                  }}
                />

                <DeleteReturnDialog
                  target={deleteReturnTarget}
                  onClose={() => setDeleteReturnTarget(null)}
                  onDeleted={({ returnRecord }) => {
                    const next = returns.filter(
                      (r) => r.id !== returnRecord.id,
                    );
                    setReturns(next);
                    emitChildChange(next, settlements);
                  }}
                />

                <SettleShareDialog
                  target={settleTarget}
                  onClose={() => setSettleTarget(null)}
                  onSaved={(record) => {
                    const next = [...settlements, record];
                    setSettlements(next);
                    emitChildChange(returns, next);
                  }}
                />
              </div>
            );
          })()
        ) : null}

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
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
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

        {editing ? (
          <div className="mt-auto border-t border-border/70 pt-4">
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="press h-10 w-full"
              onClick={handleDelete}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete transaction
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-2 border-t border-border p-4">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="press h-10"
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="gold"
          size="lg"
          disabled={activeAccounts.length === 0}
          className="press h-10 flex-1"
        >
          {editing ? "Save changes" : "Add transaction"}
        </Button>
      </div>
    </form>
  );
}
