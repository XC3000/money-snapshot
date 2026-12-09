"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  computeSplitAllowance,
  DEFAULT_SPLIT_TARGETS,
  formatSavingsVerdict,
} from "@/lib/analytics/budget-split";
import { formatINR } from "@/lib/format/currency";
import type { MonthlySplitPlan, SplitBarItem } from "@/lib/types/budget-split";
import { cn } from "@/lib/utils";
import { AmountText } from "@/components/ui/amount-text";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";

export function SplitReflectionSheet({
  open,
  onOpenChange,
  monthTitle,
  plan,
  recordedIncome,
  needsSpent,
  wantsSpent,
  savingsTaggedSpent,
  bars,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  monthTitle: string;
  plan: MonthlySplitPlan | undefined;
  recordedIncome: number;
  needsSpent: number;
  wantsSpent: number;
  savingsTaggedSpent: number;
  bars: SplitBarItem[];
  onSave: (payload: {
    reflectionWentWell: string;
    reflectionImprove: string;
  }) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent open={open} side="right" className="gap-0 sm:max-w-lg">
        {open ? (
          <SplitReflectionBody
            key={`${monthTitle}-${plan?.reflectionCompletedAt ?? "new"}`}
            monthTitle={monthTitle}
            plan={plan}
            recordedIncome={recordedIncome}
            needsSpent={needsSpent}
            wantsSpent={wantsSpent}
            savingsTaggedSpent={savingsTaggedSpent}
            bars={bars}
            onClose={() => onOpenChange(false)}
            onSave={onSave}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function SplitReflectionBody({
  monthTitle,
  plan,
  recordedIncome,
  needsSpent,
  wantsSpent,
  savingsTaggedSpent,
  bars,
  onClose,
  onSave,
}: {
  monthTitle: string;
  plan: MonthlySplitPlan | undefined;
  recordedIncome: number;
  needsSpent: number;
  wantsSpent: number;
  savingsTaggedSpent: number;
  bars: SplitBarItem[];
  onClose: () => void;
  onSave: (payload: {
    reflectionWentWell: string;
    reflectionImprove: string;
  }) => void;
}) {
  const effectiveIncome =
    plan && plan.income > 0 ? plan.income : recordedIncome;
  const targets = plan?.targets ?? DEFAULT_SPLIT_TARGETS;

  const allowance = computeSplitAllowance({
    income: effectiveIncome,
    fixedExpenses: plan?.fixedExpenses ?? 0,
    targets,
    needsSpent,
    wantsSpent,
    savingsTaggedSpent,
    daysRemaining: 0,
  });

  const verdict = formatSavingsVerdict(allowance.savingsGoalDelta, formatINR);
  const [wentWell, setWentWell] = useState(plan?.reflectionWentWell ?? "");
  const [improveNote, setImproveNote] = useState(plan?.reflectionImprove ?? "");
  const [justSaved, setJustSaved] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSave({
      reflectionWentWell: wentWell.trim(),
      reflectionImprove: improveNote.trim(),
    });
    setJustSaved(true);
    toast.success(`${monthTitle} reflection saved for this session`);
    window.setTimeout(() => {
      onClose();
    }, 550);
  }

  return (
    <form onSubmit={handleSubmit} className="flex h-full flex-col">
      <SheetHeader className="border-b border-border">
        <SheetTitle className="flex items-center gap-2 font-heading text-lg font-semibold">
          <Sparkles className="size-4 text-[var(--gold)]" aria-hidden="true" />
          Monthly Check-in · {monthTitle}
        </SheetTitle>
        <SheetDescription>
          Compare your actual Needs / Wants / Savings split against your targets.
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div className="flex flex-col gap-1.5 rounded-2xl border border-border bg-muted/35 p-3.5">
          <span className="text-xs font-medium text-muted-foreground">
            1. Take-home income
          </span>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <AmountText
              amount={effectiveIncome}
              tone="in"
              className="text-lg font-semibold"
            />
            <span className="text-xs text-muted-foreground">
              Input: {formatINR(plan?.income ?? 0)} · DB:{" "}
              {formatINR(recordedIncome)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-muted/35 p-3.5">
          <span className="text-xs font-medium text-muted-foreground">
            2. Actual split vs {targets.needs}/{targets.wants}/{targets.savings}{" "}
            target
          </span>
          <div className="flex flex-col gap-2">
            {bars.map((bar) => (
              <div
                key={bar.bucket}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <span
                    className="size-2 rounded-full"
                    style={{ background: bar.cssVar }}
                    aria-hidden="true"
                  />
                  {bar.label} (Target {bar.targetPct}%)
                </span>
                <span className="num font-medium text-foreground">
                  {formatINR(bar.actualAmount)}
                  {bar.actualPctOfIncome !== null
                    ? ` (${bar.actualPctOfIncome}%)`
                    : ""}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div
          className={cn(
            "flex flex-col gap-1 rounded-2xl border p-4 transition-all duration-300",
            justSaved
              ? "border-[var(--gold)] bg-[var(--gold)]/15 shadow-[0_0_0_3px_color-mix(in_oklch,var(--gold)_30%,transparent)]"
              : "border-[var(--gold)]/35 bg-[var(--gold)]/10",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              3. Actually saved (Income − Needs − Wants)
            </span>
            {justSaved ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                <CheckCircle2
                  className="size-3.5 text-income"
                  aria-hidden="true"
                />
                Saved
              </span>
            ) : null}
          </div>
          <AmountText
            amount={allowance.actualSaved}
            tone={allowance.actualSaved < 0 ? "out" : "in"}
            highlightGold={justSaved}
            className="text-xl font-semibold"
          />
          <p className="text-xs font-medium text-foreground">{verdict}</p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="split-went-well">What worked well this month?</Label>
          <Textarea
            id="split-went-well"
            value={wentWell}
            onChange={(e) => setWentWell(e.target.value)}
            placeholder="Moved 20% to SIP on salary day, kept wants under 30%…"
            rows={2}
            maxLength={500}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="split-improve">
            4. What should adjust next month?
          </Label>
          <Textarea
            id="split-improve"
            value={improveNote}
            onChange={(e) => setImproveNote(e.target.value)}
            placeholder="Trim weekend dining wants, raise savings target by 5%…"
            rows={3}
            maxLength={600}
          />
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-border p-4">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="press h-10"
          onClick={onClose}
        >
          Close
        </Button>
        <Button
          type="submit"
          variant="gold"
          size="lg"
          className="press h-10 flex-1"
        >
          Save reflection
        </Button>
      </div>
    </form>
  );
}
