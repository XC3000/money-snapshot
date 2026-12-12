"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCheck, Link2, Mail, Receipt } from "lucide-react";
import { toast } from "sonner";
import {
  settleAllForPersonAction,
  settleShareAction,
} from "@/lib/actions/people";
import { formatINR } from "@/lib/format/currency";
import { extractErrorReason } from "@/lib/format/error";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import type { PersonRecord, SharedExpenseForMe } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CountUp } from "@/components/ui/count-up";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { PersonAvatar } from "./person-avatar";
import { SettleAllDialog } from "./settle-all-dialog";
import { SharedWithMePanel } from "./shared-with-me-panel";

export interface PersonExpenseRow {
  transaction_id: string;
  title: string | null;
  amount: number;
  occurred_on: string;
  category_id: string | null;
  account_id: string;
  share_amount: number;
  settled_at: string | null;
}

function formatDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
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
  const [confirmSettleOpen, setConfirmSettleOpen] = useState(false);
  const [isSettlingAll, setIsSettlingAll] = useState(false);

  const totals = useMemo(() => {
    let spent = 0;
    let share = 0;
    let outstanding = 0;
    let pendingCount = 0;
    for (const r of rows) {
      spent += r.amount;
      share += r.share_amount;
      if (!r.settled_at) {
        outstanding += r.share_amount;
        pendingCount += 1;
      }
    }
    return { spent, share, outstanding, pendingCount };
  }, [rows]);

  const isLinked = Boolean(person.linked_user_id);
  const youOwe = theirShares
    .filter((r) => !r.settled_at)
    .reduce((sum, r) => sum + r.share_amount, 0);
  const net = totals.outstanding - youOwe;

  async function toggle(row: PersonExpenseRow, settled: boolean) {
    const prev = row.settled_at;
    const optimistic = settled ? new Date().toISOString() : null;
    setRows((rs) =>
      rs.map((r) =>
        r.transaction_id === row.transaction_id
          ? { ...r, settled_at: optimistic }
          : r,
      ),
    );
    const res = await settleShareAction(row.transaction_id, person.id, settled);
    if (!res.ok) {
      setRows((rs) =>
        rs.map((r) =>
          r.transaction_id === row.transaction_id
            ? { ...r, settled_at: prev }
            : r,
        ),
      );
      toast.error(res.error ?? "Could not update.");
      return;
    }
    router.refresh();
  }

  async function confirmSettleAll() {
    const before = rows;
    const now = new Date().toISOString();
    setIsSettlingAll(true);
    setRows((rs) => rs.map((r) => ({ ...r, settled_at: r.settled_at ?? now })));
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
            value={totals.spent}
            className="font-heading text-2xl font-semibold"
          />
        </div>
        <div className="flex flex-col gap-1 rounded-2xl bg-muted p-4">
          <span className="text-sm text-muted-foreground">Their share</span>
          <CountUp
            value={totals.share}
            className="font-heading text-2xl font-semibold"
          />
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
              background: "color-mix(in oklch, var(--income) 14%, transparent)",
            }}
          >
            <span className="text-sm text-muted-foreground">Owes you</span>
            <CountUp
              value={totals.outstanding}
              className="font-heading text-2xl font-semibold text-income"
            />
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <Receipt className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="font-heading font-semibold">No tagged expenses yet</p>
          <p className="max-w-xs text-sm text-muted-foreground">
            Tag {person.name} when adding an expense to track their share here.
          </p>
        </div>
      ) : (
        <ul className="stagger flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {rows.map((r) => {
            const cat = categories.find((c) => c.id === r.category_id);
            const Icon = getCategoryIcon(cat?.icon);
            const color = resolveCategoryColor(cat?.color);
            const account = accounts.find((a) => a.id === r.account_id);
            const settled = Boolean(r.settled_at);
            return (
              <li
                key={r.transaction_id}
                className="flex items-center gap-3 px-4 py-3"
              >
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    background: `color-mix(in oklch, ${color} 20%, transparent)`,
                    color,
                  }}
                  aria-hidden="true"
                >
                  <Icon className="size-4" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">
                    {r.title || cat?.name || "Expense"}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {formatDay(r.occurred_on)}
                    {account ? ` · ${account.name}` : ""} · total{" "}
                    {formatINR(r.amount)}
                  </span>
                </div>
                <div className="flex flex-col items-end">
                  <span
                    className={cn(
                      "num text-sm font-semibold tabular-nums",
                      settled
                        ? "text-muted-foreground line-through"
                        : "text-income",
                    )}
                  >
                    {formatINR(r.share_amount)}
                  </span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                    <Checkbox
                      checked={settled}
                      onCheckedChange={(v) => toggle(r, Boolean(v))}
                      aria-label={`Mark ${formatINR(r.share_amount)} share as settled`}
                    />
                    Settled
                  </label>
                </div>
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
                outstandingAmount: totals.outstanding,
                pendingCount: totals.pendingCount,
              }
            : null
        }
        pending={isSettlingAll}
        onCancel={() => setConfirmSettleOpen(false)}
        onConfirm={() => void confirmSettleAll()}
      />
    </div>
  );
}
