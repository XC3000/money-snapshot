"use client";

import { AlertTriangle, CalendarClock, Copy, Percent, Sparkles } from "lucide-react";
import {
  computeSplitAllowance,
  DEFAULT_SPLIT_TARGETS,
  formatSavingsVerdict,
} from "@/lib/analytics/budget-split";
import { formatINR } from "@/lib/format/currency";
import type { MonthlySplitPlan, SplitTargets } from "@/lib/types/budget-split";
import { cn } from "@/lib/utils";
import { AmountText } from "@/components/ui/amount-text";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function parseCurrencyInput(raw: string): number {
  const cleaned = raw.replace(/[^\d.]/g, "");
  if (!cleaned) return 0;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function parsePctInput(raw: string): number {
  const cleaned = raw.replace(/[^\d]/g, "");
  if (!cleaned) return 0;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0;
}

export function SplitCatchCard({
  monthKey,
  monthName,
  plan,
  hasPrevPlan,
  recordedIncome,
  needsSpent,
  wantsSpent,
  savingsTaggedSpent,
  daysRemaining,
  mode = "catch",
  onChangePlan,
  onCopyLastMonth,
}: {
  monthKey: string;
  monthName: string;
  plan: MonthlySplitPlan | undefined;
  hasPrevPlan: boolean;
  recordedIncome: number;
  needsSpent: number;
  wantsSpent: number;
  savingsTaggedSpent: number;
  daysRemaining: number;
  mode?: "catch" | "month";
  onChangePlan: (patch: {
    income?: number;
    fixedExpenses?: number;
    targets?: SplitTargets;
  }) => void;
  onCopyLastMonth: () => void;
}) {
  const income = plan?.income ?? 0;
  const fixedExpenses = plan?.fixedExpenses ?? 0;
  const targets = plan?.targets ?? DEFAULT_SPLIT_TARGETS;

  const allowance = computeSplitAllowance({
    income,
    fixedExpenses,
    targets,
    needsSpent,
    wantsSpent,
    savingsTaggedSpent,
    daysRemaining,
  });

  const verdict = formatSavingsVerdict(allowance.savingsGoalDelta, formatINR);
  const showAllowanceBar = income > 0;

  return (
    <Card className="rounded-3xl">
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Percent className="size-4 text-primary" aria-hidden="true" />
            {mode === "catch"
              ? `50/30/20 Catch · ${monthName}`
              : `Plan your ${monthName} split`}
          </CardTitle>
          <CardDescription>
            Expenses carry over from your recorded transactions. Enter your
            take-home income and target split to see what&apos;s left to spend
            after saving first.
          </CardDescription>
        </div>
        {hasPrevPlan ? (
          <CardAction>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCopyLastMonth}
              className="press"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              Copy last month
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {/* Live Income + Fixed Expenses + Target Split Inputs */}
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1fr_1fr_1.15fr]">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`split-income-${monthKey}`}>
                Take-home income
              </Label>
              {recordedIncome > 0 && income !== recordedIncome ? (
                <button
                  type="button"
                  onClick={() => onChangePlan({ income: recordedIncome })}
                  className="text-[11px] font-medium text-primary hover:underline focus-visible:outline-none"
                >
                  Use DB ({formatINR(recordedIncome)})
                </button>
              ) : null}
            </div>
            <div className="relative">
              <span
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm text-muted-foreground"
                aria-hidden="true"
              >
                ₹
              </span>
              <Input
                id={`split-income-${monthKey}`}
                inputMode="decimal"
                placeholder="0"
                value={income > 0 ? String(income) : ""}
                onChange={(e) =>
                  onChangePlan({ income: parseCurrencyInput(e.target.value) })
                }
                className="num h-11 pl-7 text-base font-semibold"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`split-fixed-${monthKey}`}>
                Fixed expenses
              </Label>
              <span className="text-[11px] text-muted-foreground">
                Rent, EMIs, bills
              </span>
            </div>
            <div className="relative">
              <span
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm text-muted-foreground"
                aria-hidden="true"
              >
                ₹
              </span>
              <Input
                id={`split-fixed-${monthKey}`}
                inputMode="decimal"
                placeholder="0"
                value={fixedExpenses > 0 ? String(fixedExpenses) : ""}
                onChange={(e) =>
                  onChangePlan({
                    fixedExpenses: parseCurrencyInput(e.target.value),
                  })
                }
                className="num h-11 pl-7 text-base font-semibold"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground">
                Target split (%)
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    onChangePlan({ targets: { needs: 50, wants: 30, savings: 20 } })
                  }
                  className="font-medium text-primary hover:underline"
                >
                  50/30/20
                </button>
                <span className="text-border">·</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangePlan({ targets: { needs: 40, wants: 20, savings: 40 } })
                  }
                  className="font-medium text-primary hover:underline"
                >
                  40/20/40
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "needs", label: "Needs %" },
                  { key: "wants", label: "Wants %" },
                  { key: "savings", label: "Save %" },
                ] as const
              ).map((field) => (
                <div key={field.key} className="relative">
                  <Label
                    htmlFor={`split-pct-${field.key}-${monthKey}`}
                    className="sr-only"
                  >
                    {field.label}
                  </Label>
                  <Input
                    id={`split-pct-${field.key}-${monthKey}`}
                    inputMode="numeric"
                    aria-label={field.label}
                    value={String(targets[field.key])}
                    onChange={(e) =>
                      onChangePlan({
                        targets: {
                          ...targets,
                          [field.key]: parsePctInput(e.target.value),
                        },
                      })
                    }
                    className="num h-11 pr-6 text-center font-medium"
                  />
                  <span
                    className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground"
                    aria-hidden="true"
                  >
                    %
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Target Sum Warning */}
        {allowance.isInvalidTargetSum ? (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-2xl border border-[var(--warn)]/45 bg-[var(--warn)]/12 px-4 py-2.5 text-xs text-foreground"
          >
            <AlertTriangle
              className="size-4 shrink-0 text-[var(--warn)]"
              aria-hidden="true"
            />
            <span>
              Your target percentages currently add up to{" "}
              <strong className="num font-semibold">
                {allowance.targetPctSum}%
              </strong>{" "}
              (aim for 100%).
            </span>
          </div>
        ) : null}

        {/* Save-First + Fixed Expenses Formula Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/40 px-4 py-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">
              Income − Fixed ({formatINR(fixedExpenses)}) − Save {targets.savings}% ({formatINR(allowance.targetSavings)})
            </span>
            <div className="flex flex-wrap items-baseline gap-2">
              <AmountText
                amount={allowance.spendingAllowance}
                tone={allowance.isNegativeAllowance ? "out" : "neutral"}
                className="text-xl font-semibold"
              />
              <span className="text-xs text-muted-foreground">
                flexible spending allowance
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="flex flex-col items-end">
              <span className="text-muted-foreground">
                {fixedExpenses > 0 ? "Non-fixed (DB)" : "Needs + Wants (DB)"}
              </span>
              <AmountText
                amount={
                  fixedExpenses > 0
                    ? allowance.nonFixedSpent
                    : allowance.spentOnNeedsAndWants
                }
                tone="out"
                className="text-sm font-semibold"
              />
            </div>
            {income > 0 ? (
              <div className="flex flex-col items-end">
                <span className="text-muted-foreground">Actual saved</span>
                <AmountText
                  amount={allowance.actualSaved}
                  tone={allowance.actualSaved < 0 ? "out" : "in"}
                  className="text-sm font-semibold"
                />
              </div>
            ) : null}
          </div>
        </div>

        {/* Negative Allowance / Fixed Exceeds Needs Warning */}
        {allowance.isNegativeAllowance ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-2xl border border-[var(--warn)]/45 bg-[var(--warn)]/12 px-4 py-2.5 text-xs leading-relaxed text-foreground"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-[var(--warn)]"
              aria-hidden="true"
            />
            <span>
              Your fixed expenses and {targets.savings}% savings target exceed
              your income by{" "}
              <strong className="num font-semibold">
                {formatINR(Math.abs(allowance.spendingAllowance))}
              </strong>
              . Adjust fixed expenses or lower the savings target for a positive
              buffer.
            </span>
          </div>
        ) : allowance.fixedExceedsNeedsTarget ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-2xl border border-[var(--warn)]/45 bg-[var(--warn)]/12 px-4 py-2.5 text-xs leading-relaxed text-foreground"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-[var(--warn)]"
              aria-hidden="true"
            />
            <span>
              Fixed expenses ({formatINR(fixedExpenses)}) exceed your{" "}
              {targets.needs}% Needs target ({formatINR(allowance.targetNeeds)})
              by{" "}
              <strong className="num font-semibold">
                {formatINR(fixedExpenses - allowance.targetNeeds)}
              </strong>
              .
            </span>
          </div>
        ) : null}

        {/* Spending Money Left Bar or Empty State */}
        {!showAllowanceBar ? (
          <EmptyState
            icon={<Sparkles className="size-5" aria-hidden="true" />}
            title="Enter your income to calculate"
            message="Plan your month to see what's left to spend across Needs, Wants, and Savings."
            ctaLabel={
              recordedIncome > 0
                ? `Use DB income (${formatINR(recordedIncome)})`
                : "Enter monthly income"
            }
            onAction={() => {
              if (recordedIncome > 0) {
                onChangePlan({ income: recordedIncome });
              } else {
                document.getElementById(`split-income-${monthKey}`)?.focus();
              }
            }}
            className="py-8"
          />
        ) : (
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium text-muted-foreground">
                  {fixedExpenses > 0
                    ? "Flexible spending left (after fixed & savings)"
                    : "Spending money left (Needs + Wants)"}
                </span>
                <div className="flex flex-wrap items-baseline gap-2">
                  <AmountText
                    amount={allowance.spendingMoneyLeft}
                    tone={allowance.isOverspent ? "out" : "in"}
                    className="text-2xl font-semibold"
                  />
                  <span className="text-xs text-muted-foreground">
                    of {formatINR(allowance.spendingAllowance)}
                    {fixedExpenses > 0 && allowance.effectiveFixedSpent > 0
                      ? ` (${formatINR(allowance.effectiveFixedSpent)} fixed already in DB)`
                      : ""}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-full border border-border bg-muted/50 px-3 py-1.5 text-xs">
                <CalendarClock
                  className="size-3.5 text-primary"
                  aria-hidden="true"
                />
                {allowance.daysRemaining > 0 ? (
                  <span>
                    <strong className="num font-semibold text-foreground">
                      {formatINR(allowance.safeDailySpend)}
                    </strong>
                    <span className="text-muted-foreground">
                      /day · {allowance.daysRemaining}{" "}
                      {allowance.daysRemaining === 1 ? "day" : "days"} left
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">Month ended</span>
                )}
              </div>
            </div>

            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={allowance.usedAllowancePct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Spending allowance used"
            >
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-500",
                  allowance.isOverspent || allowance.isNegativeAllowance
                    ? "bg-expense"
                    : allowance.usedAllowancePct >= 85
                      ? "bg-[var(--warn)]"
                      : "bg-primary",
                )}
                style={{ width: `${allowance.usedAllowancePct}%` }}
              />
            </div>

            {allowance.isOverspent ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-[var(--warn)]/45 bg-[var(--warn)]/12 px-3 py-2 text-xs text-foreground"
              >
                <AlertTriangle
                  className="mt-0.5 size-3.5 shrink-0 text-[var(--warn)]"
                  aria-hidden="true"
                />
                <span>
                  Needs &amp; Wants spending has crossed your{" "}
                  {targets.needs + targets.wants}% allowance by{" "}
                  <strong className="num font-semibold">
                    {formatINR(Math.abs(allowance.spendingMoneyLeft))}
                  </strong>
                  , dipping into your {targets.savings}% savings target.
                </span>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  Savings check:
                </span>{" "}
                {verdict}
                {allowance.savingsTaggedSpent > 0
                  ? ` (${formatINR(allowance.savingsTaggedSpent)} logged in savings categories)`
                  : ""}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
