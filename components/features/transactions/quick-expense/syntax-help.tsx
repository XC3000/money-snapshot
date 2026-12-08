"use client";

import { ChevronDown, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

const EXAMPLES = [
  "450 swiggy dinner",
  "1200 25 aug #groceries weekly veggies // bigbasket",
  "80 yesterday @cash auto to office",
] as const;

const LEGEND: { token: string; label: string; className: string }[] = [
  { token: "450 · 1.5k · ₹99", label: "amount", className: "bg-expense/14 text-expense" },
  {
    token: "yesterday · 25 aug · 12th · last fri",
    label: "date",
    className: "bg-primary/12 text-primary",
  },
  { token: "#food", label: "category", className: "bg-secondary text-secondary-foreground" },
  { token: "@cash", label: "account", className: "bg-chart-4/14 text-chart-4" },
  { token: "// note", label: "description", className: "bg-muted text-muted-foreground" },
];

/**
 * Teaches the grammar. Open by default while the input is empty, then folds
 * into a single line so it never competes with the preview.
 */
export function SyntaxHelp({
  open,
  onOpenChange,
  onExample,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExample: (example: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border/80 bg-card/60">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        aria-controls="quick-expense-help"
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <Lightbulb className="size-3.5 text-gold" aria-hidden="true" />
        Type it the way you’d say it, in any order
        <ChevronDown
          className={cn("ml-auto size-3.5 transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div id="quick-expense-help" className="flex flex-col gap-3 px-3 pb-3">
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs">
            {LEGEND.map((item) => (
              <div key={item.label} className="contents">
                <dt className="text-muted-foreground">{item.label}</dt>
                <dd>
                  <code
                    className={cn("rounded-md px-1.5 py-0.5 font-mono text-[11px]", item.className)}
                  >
                    {item.token}
                  </code>
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-[11px] leading-4 text-muted-foreground">
            Dates without a year always mean the most recent one that has already
            happened, so “25 Dec” typed in early December means last year.
          </p>
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              Tap an example
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => onExample(example)}
                  className="press rounded-lg border border-border bg-muted/50 px-2 py-1 text-left font-mono text-[11px] text-foreground transition-colors hover:bg-muted"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
