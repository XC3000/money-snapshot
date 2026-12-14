"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Link2,
  Mail,
  Pencil,
  Receipt,
  RotateCcw,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteSettlementAction,
  settleAllForPersonAction,
  settleShareAction,
} from "@/lib/actions/people";
import { getPersonShareBreakdown, returnedTotal } from "@/lib/analytics/spend";
import { formatINR } from "@/lib/format/currency";
import { extractErrorReason } from "@/lib/format/error";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import type {
  PersonRecord,
  SharedExpenseForMe,
  TransactionReturn,
  TransactionShare,
  TransactionShareSettlement,
} from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CountUp } from "@/components/ui/count-up";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { PersonAvatar } from "./person-avatar";
import {
  DeleteReturnDialog,
  type DeleteReturnTarget,
} from "./delete-return-dialog";
import { ReturnDialog, type ReturnDialogTarget } from "./return-dialog";
import { SettleAllDialog } from "./settle-all-dialog";
import {
  SettleShareDialog,
  type SettleShareTarget,
} from "./settle-share-dialog";
import { SharedWithMePanel } from "./shared-with-me-panel";

export interface PersonExpenseRow {
  transaction_id: string;
  title: string | null;
  amount: number;
  occurred_on: string;
  created_at?: string;
  category_id: string | null;
  account_id: string;
  share_amount: number;
  settled_at: string | null;
  all_shares?: TransactionShare[];
  returns?: TransactionReturn[];
  settlements?: TransactionShareSettlement[];
}

function formatDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatTimestamp(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function roundCurrency(v: number) {
  return Math.round(v * 100) / 100;
}

export function PersonDetailView({
  person,
  rows: initialRows,
  theirShares = [],
}: {
  person: PersonRecord;
  rows: PersonExpenseRow[];
  /** Expenses this (linked) person tagged me on. */
  theirShares?: SharedExpenseForMe[];
}) {
  const router = useRouter();
  const { categories, accounts } = useQuickAdd();
  const [rows, setRows] = useState(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const [confirmSettleOpen, setConfirmSettleOpen] = useState(false);
  const [isSettlingAll, setIsSettlingAll] = useState(false);
  const [returnTarget, setReturnTarget] = useState<ReturnDialogTarget | null>(
    null,
  );
  const [deleteReturnTarget, setDeleteReturnTarget] =
    useState<DeleteReturnTarget | null>(null);
  const [settleTarget, setSettleTarget] = useState<SettleShareTarget | null>(
    null,
  );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);

  const enriched = useMemo(() => {
    return rows.map((r) => {
      const shares = r.all_shares?.length
        ? r.all_shares
        : [
            {
              person_id: person.id,
              share_amount: r.share_amount,
              settled_at: r.settled_at,
            },
          ];
      const returns = r.returns ?? [];
      const settlements = r.settlements;
      const breakdown = getPersonShareBreakdown(
        { shares, returns, settlements },
        person.id,
      );
      const txReturned = returnedTotal({ kind: "expense", returns });
      const netOrderAmount = Math.max(
        0,
        roundCurrency(r.amount - txReturned),
      );
      return {
        row: r,
        shares,
        returns,
        settlements: settlements ?? [],
        breakdown,
        txReturned,
        netOrderAmount,
      };
    });
  }, [rows, person.id]);

  const totals = useMemo(() => {
    let grossSpent = 0;
    let txReturned = 0;
    let originalShare = 0;
    let returned = 0;
    let netShare = 0;
    let settled = 0;
    let outstanding = 0;
    let pendingCount = 0;

    for (const item of enriched) {
      grossSpent += item.row.amount;
      txReturned += item.txReturned;
      originalShare += item.breakdown.originalShare;
      returned += item.breakdown.returned;
      netShare += item.breakdown.netShare;
      settled += item.breakdown.settled;
      outstanding += item.breakdown.remaining;
      if (item.breakdown.remaining > 0.004) {
        pendingCount += 1;
      }
    }

    return {
      grossSpent: roundCurrency(grossSpent),
      txReturned: roundCurrency(txReturned),
      netSpent: Math.max(0, roundCurrency(grossSpent - txReturned)),
      originalShare: roundCurrency(originalShare),
      returned: roundCurrency(returned),
      netShare: roundCurrency(netShare),
      settled: roundCurrency(settled),
      outstanding: roundCurrency(outstanding),
      pendingCount,
    };
  }, [enriched]);

  const isLinked = Boolean(person.linked_user_id);
  const youOwe = theirShares.reduce((sum, r) => {
    const net = Math.max(0, r.share_amount - (r.returned_amount ?? 0));
    const paid = r.settled_amount ?? (r.settled_at ? net : 0);
    return sum + Math.max(0, net - paid);
  }, 0);
  const net = roundCurrency(totals.outstanding - youOwe);

  function toggleExpanded(txId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(txId)) next.delete(txId);
      else next.add(txId);
      return next;
    });
  }

  async function toggleQuickSettle(
    item: (typeof enriched)[number],
    settled: boolean,
  ) {
    const r = item.row;
    const prevRows = rows;
    const optimisticAt = settled ? new Date().toISOString() : null;
    setRows((rs) =>
      rs.map((row) => {
        if (row.transaction_id !== r.transaction_id) return row;
        if (!settled) {
          return { ...row, settled_at: null, settlements: [] };
        }
        const rem = item.breakdown.remaining;
        if (rem <= 0) return { ...row, settled_at: optimisticAt };
        const optimisticSettlement: TransactionShareSettlement = {
          id: `temp-${Date.now()}`,
          person_id: person.id,
          amount: rem,
          settled_at: optimisticAt!,
          note: null,
        };
        return {
          ...row,
          settled_at: optimisticAt,
          settlements: [...(row.settlements ?? []), optimisticSettlement],
        };
      }),
    );

    const res = await settleShareAction(r.transaction_id, person.id, settled);
    if (!res.ok) {
      setRows(prevRows);
      toast.error(res.error ?? "Could not update.");
      return;
    }
    router.refresh();
  }

  async function confirmSettleAll() {
    const before = rows;
    const now = new Date().toISOString();
    setIsSettlingAll(true);
    setRows((rs) =>
      rs.map((row) => {
        const match = enriched.find(
          (e) => e.row.transaction_id === row.transaction_id,
        );
        const rem = match?.breakdown.remaining ?? 0;
        if (rem <= 0) return row;
        return {
          ...row,
          settled_at: now,
          settlements: [
            ...(row.settlements ?? []),
            {
              id: `temp-${row.transaction_id}`,
              person_id: person.id,
              amount: rem,
              settled_at: now,
              note: null,
            },
          ],
        };
      }),
    );
    try {
      const res = await settleAllForPersonAction(person.id);
      if (!res.ok) {
        setRows(before);
        toast.error(res.error ?? "Could not settle.");
        return;
      }
      setConfirmSettleOpen(false);
      toast.success(`All settled with ${person.name}`);
      router.refresh();
    } catch (err) {
      setRows(before);
      toast.error(extractErrorReason(err, "Could not settle."));
    } finally {
      setIsSettlingAll(false);
    }
  }

  async function handleDeleteSettlement(txId: string, settlementId: string) {
    setDeletingEventId(settlementId);
    const prevRows = rows;
    setRows((rs) =>
      rs.map((row) =>
        row.transaction_id === txId
          ? {
              ...row,
              settled_at: null,
              settlements: (row.settlements ?? []).filter(
                (s) => s.id !== settlementId,
              ),
            }
          : row,
      ),
    );
    try {
      const res = await deleteSettlementAction(settlementId);
      if (!res.ok) {
        setRows(prevRows);
        toast.error(res.error ?? "Could not remove settlement.");
        return;
      }
      toast.success("Payment entry removed");
      router.refresh();
    } catch (err) {
      setRows(prevRows);
      toast.error(extractErrorReason(err, "Could not remove settlement."));
    } finally {
      setDeletingEventId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/people"
        className="press inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        People
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <PersonAvatar name={person.name} seed={person.id} size="lg" />
          <div className="flex flex-col gap-0.5">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
              {person.name}
            </h1>
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              {person.email ? (
                <>
                  <Mail className="size-3.5" aria-hidden="true" />
                  {person.email}
                </>
              ) : (
                "No email"
              )}
              {person.archived ? " · Archived" : null}
            </span>
            {isLinked ? (
              <span className="inline-flex w-fit items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                <Link2 className="size-3" aria-hidden="true" />
                On Paisa · you&rsquo;re in each other&rsquo;s people
              </span>
            ) : null}
          </div>
        </div>
        {totals.outstanding > 0 ? (
          <Button
            onClick={() => setConfirmSettleOpen(true)}
            size="lg"
            className="press rounded-full"
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            Settle all
          </Button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1 rounded-2xl bg-muted p-4">
          <span className="text-sm text-muted-foreground">Spent together</span>
          <CountUp
            value={totals.netSpent}
            className="font-heading text-2xl font-semibold"
          />
          {totals.txReturned > 0 ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatINR(totals.grossSpent)} gross · −{formatINR(totals.txReturned)}{" "}
              returns
            </span>
          ) : null}
        </div>
        <div className="flex flex-col gap-1 rounded-2xl bg-muted p-4">
          <span className="text-sm text-muted-foreground">Their share</span>
          <CountUp
            value={totals.netShare}
            className="font-heading text-2xl font-semibold"
          />
          {totals.returned > 0 || totals.settled > 0 ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              {totals.returned > 0
                ? `${formatINR(totals.originalShare)} − ${formatINR(totals.returned)} ret`
                : formatINR(totals.originalShare)}
              {totals.settled > 0
                ? ` · ${formatINR(totals.settled)} paid`
                : ""}
            </span>
          ) : null}
        </div>
        {isLinked && youOwe > 0 ? (
          <div
            className="flex flex-col gap-1 rounded-2xl p-4"
            style={{
              background: `color-mix(in oklch, var(${net >= 0 ? "--income" : "--expense"}) 14%, transparent)`,
            }}
          >
            <span className="text-sm text-muted-foreground">
              {net >= 0 ? "Net: owes you" : "Net: you owe"}
            </span>
            <CountUp
              value={Math.abs(net)}
              className={cn(
                "font-heading text-2xl font-semibold",
                net >= 0 ? "text-income" : "text-expense",
              )}
            />
            <span className="text-xs text-muted-foreground">
              {formatINR(totals.outstanding)} owed to you −{" "}
              {formatINR(youOwe)} you owe
            </span>
          </div>
        ) : (
          <div
            className="flex flex-col gap-1 rounded-2xl p-4"
            style={{
              background: `color-mix(in oklch, var(${totals.outstanding < 0 ? "--expense" : "--income"}) 14%, transparent)`,
            }}
          >
            <span className="text-sm text-muted-foreground">
              {totals.outstanding < 0 ? "Refund owed to them" : "Owes you"}
            </span>
            <CountUp
              value={Math.abs(totals.outstanding)}
              className={cn(
                "font-heading text-2xl font-semibold",
                totals.outstanding < 0 ? "text-expense" : "text-income",
              )}
            />
          </div>
        )}
      </div>

      {enriched.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <Receipt className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="font-heading font-semibold">No tagged expenses yet</p>
          <p className="max-w-xs text-sm text-muted-foreground">
            Tag {person.name} when adding an expense to track their share here.
          </p>
        </div>
      ) : (
        <ul className="stagger flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {enriched.map((item) => {
            const { row: r, breakdown, returns, settlements, txReturned, netOrderAmount } =
              item;
            const cat = categories.find((c) => c.id === r.category_id);
            const Icon = getCategoryIcon(cat?.icon);
            const color = resolveCategoryColor(cat?.color);
            const account = accounts.find((a) => a.id === r.account_id);
            const isSettled = breakdown.remaining === 0 && breakdown.netShare > 0;
            const isFullyReturned = breakdown.netShare === 0 && breakdown.returned > 0;
            const isOverSettled = breakdown.remaining < 0;
            const isExpanded = expandedIds.has(r.transaction_id);
            const eventCount = returns.length + settlements.length;
            const maxReturnable = Math.max(
              0,
              roundCurrency(r.amount - txReturned),
            );

            // Chronological timeline of returns & settlements for this expense
            const timelineEvents = [
              ...returns.map((ret) => {
                const personAlloc =
                  ret.allocations.find((a) => a.person_id === person.id)
                    ?.amount ?? 0;
                return {
                  id: ret.id,
                  kind: "return" as const,
                  timestamp: ret.occurred_at,
                  totalAmount: ret.amount,
                  personAmount: personAlloc,
                  accountId: ret.account_id,
                  note: ret.note,
                  returnRecord: ret,
                };
              }),
              ...settlements.map((s) => ({
                id: s.id,
                kind: "settlement" as const,
                timestamp: s.settled_at,
                totalAmount: s.amount,
                personAmount: s.amount,
                accountId: null as string | null,
                note: s.note,
                returnRecord: null as TransactionReturn | null,
              })),
            ].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

            const hasAdjustments =
              breakdown.returned > 0 || breakdown.settled > 0;

            return (
              <li
                key={r.transaction_id}
                className="flex flex-col gap-2.5 px-4 py-3.5"
              >
                <div className="flex flex-wrap items-start gap-3">
                  <span
                    className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      background: `color-mix(in oklch, ${color} 20%, transparent)`,
                      color,
                    }}
                    aria-hidden="true"
                  >
                    <Icon className="size-4" />
                  </span>

                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium">
                        {r.title || cat?.name || "Expense"}
                      </span>
                      {isFullyReturned ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          Returned
                        </span>
                      ) : isOverSettled ? (
                        <span className="rounded-full bg-expense/12 px-2 py-0.5 text-[10px] font-semibold text-expense">
                          Refund {formatINR(Math.abs(breakdown.remaining))} to{" "}
                          {person.name}
                        </span>
                      ) : breakdown.settled > 0 && breakdown.remaining > 0 ? (
                        <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          Partial
                        </span>
                      ) : null}
                    </div>

                    <span className="truncate text-xs text-muted-foreground tabular-nums">
                      {formatDay(r.occurred_on)}
                      {account ? ` · ${account.name}` : ""} · order{" "}
                      {formatINR(r.amount)}
                      {txReturned > 0
                        ? ` (net ${formatINR(netOrderAmount)})`
                        : ""}
                    </span>

                    {hasAdjustments ? (
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Share {formatINR(breakdown.originalShare)}
                        {breakdown.returned > 0
                          ? ` − ${formatINR(breakdown.returned)} return`
                          : ""}
                        {breakdown.settled > 0
                          ? ` − ${formatINR(breakdown.settled)} paid`
                          : ""}
                        {breakdown.remaining > 0
                          ? ` = ${formatINR(breakdown.remaining)} due`
                          : ""}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={cn(
                        "num text-sm font-semibold tabular-nums",
                        isSettled || isFullyReturned
                          ? "text-muted-foreground line-through"
                          : isOverSettled
                            ? "text-expense"
                            : "text-income",
                      )}
                    >
                      {isSettled || isFullyReturned
                        ? formatINR(breakdown.originalShare)
                        : formatINR(Math.abs(breakdown.remaining))}
                    </span>

                    {breakdown.netShare > 0 ? (
                      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                        <Checkbox
                          checked={isSettled}
                          onCheckedChange={(v) =>
                            void toggleQuickSettle(item, Boolean(v))
                          }
                          aria-label={`Mark ${formatINR(breakdown.netShare)} share as settled`}
                        />
                        Settled
                      </label>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        ₹0 due
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-12">
                  {maxReturnable > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setReturnTarget({
                          transactionId: r.transaction_id,
                          title: r.title || cat?.name || "Expense",
                          originalAmount: r.amount,
                          accountId: r.account_id,
                          shares: item.shares,
                          returns,
                          focusPersonId: person.id,
                        })
                      }
                      className="press inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      <RotateCcw className="size-3" aria-hidden="true" />
                      Record return
                    </button>
                  ) : null}

                  {breakdown.remaining > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setSettleTarget({
                          transactionId: r.transaction_id,
                          title: r.title || cat?.name || "Expense",
                          person,
                          originalShare: breakdown.originalShare,
                          returned: breakdown.returned,
                          netShare: breakdown.netShare,
                          settled: breakdown.settled,
                          remaining: breakdown.remaining,
                        })
                      }
                      className="press inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                    >
                      <Wallet className="size-3" aria-hidden="true" />
                      {breakdown.settled > 0
                        ? "Add payment"
                        : "Settle / partial"}
                    </button>
                  ) : null}

                  {eventCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => toggleExpanded(r.transaction_id)}
                      aria-expanded={isExpanded}
                      className="press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Clock className="size-3" aria-hidden="true" />
                      History ({eventCount})
                      {isExpanded ? (
                        <ChevronUp className="size-3" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="size-3" aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                </div>

                {isExpanded && timelineEvents.length > 0 ? (
                  <div className="ml-12 flex flex-col gap-2 rounded-xl border border-border bg-muted/35 p-3 text-xs">
                    <div className="flex items-center justify-between text-muted-foreground tabular-nums">
                      <span>
                        Initial share ·{" "}
                        {r.created_at
                          ? formatTimestamp(r.created_at)
                          : formatDay(r.occurred_on)}
                      </span>
                      <span className="font-medium text-foreground">
                        {formatINR(breakdown.originalShare)}
                      </span>
                    </div>

                    <ul className="flex flex-col gap-1.5 border-t border-border/70 pt-2">
                      {timelineEvents.map((ev) => {
                        const retAcc = ev.accountId
                          ? accounts.find((a) => a.id === ev.accountId)
                          : null;
                        const isBusy = deletingEventId === ev.id;
                        return (
                          <li
                            key={`${ev.kind}-${ev.id}`}
                            className="flex items-start justify-between gap-2"
                          >
                            <div className="flex min-w-0 flex-1 flex-col">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                                    ev.kind === "return"
                                      ? "bg-muted text-foreground"
                                      : "bg-income/12 text-income",
                                  )}
                                >
                                  {ev.kind === "return" ? "Return" : "Paid"}
                                </span>
                                <span className="text-muted-foreground">
                                  {formatTimestamp(ev.timestamp)}
                                </span>
                                {retAcc ? (
                                  <span className="text-muted-foreground">
                                    · → {retAcc.name}
                                  </span>
                                ) : null}
                              </div>
                              {ev.note ? (
                                <span className="mt-0.5 text-foreground/90">
                                  {ev.note}
                                </span>
                              ) : null}
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <span className="num font-medium tabular-nums">
                                {ev.kind === "return" &&
                                ev.personAmount !== ev.totalAmount
                                  ? `−${formatINR(ev.personAmount)} (of ${formatINR(ev.totalAmount)})`
                                  : `−${formatINR(ev.personAmount)}`}
                              </span>
                              {ev.kind === "return" && ev.returnRecord ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setReturnTarget({
                                      transactionId: r.transaction_id,
                                      title: r.title || cat?.name || "Expense",
                                      originalAmount: r.amount,
                                      accountId: r.account_id,
                                      shares: item.shares,
                                      returns,
                                      focusPersonId: person.id,
                                      editingReturn: ev.returnRecord!,
                                    })
                                  }
                                  aria-label="Edit return entry"
                                  className="press flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                                >
                                  <Pencil className="size-3" aria-hidden="true" />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  if (ev.kind === "return" && ev.returnRecord) {
                                    setDeleteReturnTarget({
                                      transactionId: r.transaction_id,
                                      returnRecord: ev.returnRecord,
                                      title: r.title || cat?.name || "Expense",
                                    });
                                  } else {
                                    void handleDeleteSettlement(
                                      r.transaction_id,
                                      ev.id,
                                    );
                                  }
                                }}
                                aria-label={`Delete ${ev.kind} entry`}
                                className="press flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                              >
                                <Trash2 className="size-3" aria-hidden="true" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="flex items-center justify-between border-t border-border/70 pt-2 font-medium tabular-nums">
                      <span>Remaining owed</span>
                      <span
                        className={cn(
                          breakdown.remaining > 0
                            ? "text-income"
                            : breakdown.remaining < 0
                              ? "text-expense"
                              : "text-muted-foreground",
                        )}
                      >
                        {formatINR(breakdown.remaining)}
                      </span>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {theirShares.length > 0 ? (
        <SharedWithMePanel
          rows={theirShares}
          title={`${person.name} tagged you`}
        />
      ) : null}

      <SettleAllDialog
        target={
          confirmSettleOpen
            ? {
                person,
                outstandingAmount: Math.max(0, totals.outstanding),
                pendingCount: totals.pendingCount,
              }
            : null
        }
        pending={isSettlingAll}
        onCancel={() => setConfirmSettleOpen(false)}
        onConfirm={() => void confirmSettleAll()}
      />

      <ReturnDialog
        target={returnTarget}
        onClose={() => setReturnTarget(null)}
        onSaved={(record) => {
          if (!returnTarget) return;
          setRows((rs) =>
            rs.map((row) => {
              if (row.transaction_id !== returnTarget.transactionId) return row;
              const prevReturns = row.returns ?? [];
              const exists = prevReturns.some((ret) => ret.id === record.id);
              return {
                ...row,
                returns: exists
                  ? prevReturns.map((ret) =>
                      ret.id === record.id ? record : ret,
                    )
                  : [...prevReturns, record],
              };
            }),
          );
          setExpandedIds((prev) =>
            new Set(prev).add(returnTarget.transactionId),
          );
          router.refresh();
        }}
      />

      <DeleteReturnDialog
        target={deleteReturnTarget}
        onClose={() => setDeleteReturnTarget(null)}
        onDeleted={({ transactionId, returnRecord }) => {
          setRows((rs) =>
            rs.map((row) =>
              row.transaction_id === transactionId
                ? {
                    ...row,
                    returns: (row.returns ?? []).filter(
                      (ret) => ret.id !== returnRecord.id,
                    ),
                  }
                : row,
            ),
          );
          router.refresh();
        }}
      />

      <SettleShareDialog
        target={settleTarget}
        onClose={() => setSettleTarget(null)}
        onSaved={(settlement) => {
          if (!settleTarget) return;
          setRows((rs) =>
            rs.map((row) =>
              row.transaction_id === settleTarget.transactionId
                ? {
                    ...row,
                    settlements: [...(row.settlements ?? []), settlement],
                  }
                : row,
            ),
          );
          setExpandedIds((prev) =>
            new Set(prev).add(settleTarget.transactionId),
          );
          router.refresh();
        }}
      />
    </div>
  );
}
