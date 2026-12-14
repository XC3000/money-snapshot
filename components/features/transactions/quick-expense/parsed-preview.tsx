"use client";

import { useMemo, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronDown,
  History,
  Info,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Text,
} from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatINR } from "@/lib/format/currency";
import {
  ACCOUNT_TYPE_META,
  getCategoryIcon,
  resolveCategoryColor,
} from "@/lib/format/icons";
import { isoToLocalDate } from "@/lib/parsers/natural-date";
import { filterExpenseCategories } from "@/lib/parsers/quick-expense";
import type { AccountRecord, CategoryRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import type { EffectiveQuickExpense } from "./types";

interface ParsedPreviewProps {
  value: EffectiveQuickExpense;
  allCategories: CategoryRecord[];
  expenseCategories: CategoryRecord[];
  accounts: AccountRecord[];
  todayIso: string;
  descriptionOpen: boolean;
  onToggleDescription: () => void;
  onPickDate: (iso: string | undefined) => void;
  onPickCategory: (categoryId: string | undefined) => void;
  onPickAccount: (accountId: string | undefined) => void;
}

/**
 * The "receipt": what will be saved, as editable chips, plus a short
 * plain-language explanation of every inference the parser made.
 */
export function ParsedPreview({
  value,
  allCategories,
  expenseCategories,
  accounts,
  todayIso,
  descriptionOpen,
  onToggleDescription,
  onPickDate,
  onPickCategory,
  onPickAccount,
}: ParsedPreviewProps) {
  const reduceMotion = useReducedMotion();
  const catIndex = value.category
    ? Math.max(0, allCategories.findIndex((c) => c.id === value.category?.id))
    : 0;
  const catColor = value.category
    ? resolveCategoryColor(value.category.color, value.category.icon, catIndex)
    : "var(--muted-foreground)";
  const CatIcon = getCategoryIcon(value.category?.icon);

  const insights = buildInsights(value, todayIso);

  return (
    <section
      aria-label="Expense preview"
      className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/30 p-3.5"
    >
      {/* Amount + title */}
      <div className="flex items-start gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: `color-mix(in oklch, ${catColor} 18%, transparent)`,
            color: catColor,
          }}
          aria-hidden="true"
        >
          <CatIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <div aria-live="polite" className="flex items-baseline gap-2">
            <motion.span
              key={value.amount ?? "none"}
              initial={reduceMotion ? false : { opacity: 0.4, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className={cn(
                "font-heading text-2xl leading-tight font-semibold tabular-nums",
                value.amount ? "text-expense" : "text-muted-foreground/60",
              )}
            >
              {value.amount ? `−${formatINR(value.amount)}` : "₹0"}
            </motion.span>
            {!value.amount ? (
              <span className="text-xs text-muted-foreground">
                Start with an amount
              </span>
            ) : null}
          </div>
          <p
            className={cn(
              "truncate text-sm",
              value.title ? "font-medium text-foreground" : "text-muted-foreground",
            )}
          >
            {value.title || "Untitled — add a few words like “Swiggy dinner”"}
          </p>
          {value.description && !descriptionOpen ? (
            <p className="truncate text-xs text-muted-foreground">
              {value.description}
            </p>
          ) : null}
        </div>
      </div>

      {/* Editable field chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <DateChip
          value={value}
          todayIso={todayIso}
          onPick={onPickDate}
        />
        <CategoryChip
          value={value}
          color={catColor}
          allCategories={allCategories}
          expenseCategories={expenseCategories}
          onPick={onPickCategory}
        />
        <AccountChip value={value} accounts={accounts} onPick={onPickAccount} />
        <button
          type="button"
          onClick={onToggleDescription}
          aria-expanded={descriptionOpen}
          className={cn(
            CHIP,
            descriptionOpen || value.description
              ? "border-border bg-card text-foreground"
              : "border-dashed border-border bg-transparent text-muted-foreground",
          )}
        >
          {value.description ? (
            <Text className="size-3.5" aria-hidden="true" />
          ) : (
            <Plus className="size-3.5" aria-hidden="true" />
          )}
          Description
        </button>
      </div>

      {insights.length > 0 ? (
        <ul className="flex flex-col gap-1 border-t border-border/70 pt-2.5">
          {insights.map((item) => (
            <li
              key={item.key}
              className={cn(
                "flex items-start gap-1.5 text-xs leading-5",
                item.tone === "error" ? "text-destructive" : "text-muted-foreground",
              )}
            >
              <span className="mt-[3px] shrink-0">{item.icon}</span>
              <span>{item.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

const CHIP =
  "press inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function ChipTrigger({
  children,
  tone = "default",
  edited,
  ...props
}: React.ComponentProps<"button"> & {
  tone?: "default" | "error" | "new";
  edited?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        CHIP,
        tone === "error"
          ? "border-destructive/50 bg-destructive/10 text-destructive"
          : tone === "new"
            ? "border-dashed border-primary/60 bg-primary/8 text-foreground"
            : "border-border bg-card text-foreground hover:bg-muted",
      )}
    >
      {children}
      {edited ? (
        <span
          className="size-1.5 rounded-full bg-primary"
          aria-label="set manually"
        />
      ) : null}
      <ChevronDown className="size-3 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}

function ResetRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-primary hover:bg-muted"
    >
      <RotateCcw className="size-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}

function DateChip({
  value,
  todayIso,
  onPick,
}: {
  value: EffectiveQuickExpense;
  todayIso: string;
  onPick: (iso: string | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = isoToLocalDate(value.occurredOn);
  const today = isoToLocalDate(todayIso);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <ChipTrigger
            tone={value.isFutureDate ? "error" : "default"}
            edited={value.dateSource === "manual"}
            aria-label={`Date: ${value.dateLabel}. Change date`}
          />
        }
      >
        <CalendarDays className="size-3.5 text-primary" aria-hidden="true" />
        <span className="tabular-nums">{value.dateLabel}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={value.isFutureDate ? today : selected}
          captionLayout="dropdown"
          startMonth={new Date(2015, 0)}
          endMonth={today}
          disabled={{ after: today }}
          onSelect={(day) => {
            if (!day) return;
            onPick(format(day, "yyyy-MM-dd"));
            setOpen(false);
          }}
        />
        {value.dateSource === "manual" ? (
          <div className="border-t border-border p-1">
            <ResetRow
              label="Use the date from what I typed"
              onClick={() => {
                onPick(undefined);
                setOpen(false);
              }}
            />
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function CategoryChip({
  value,
  color,
  allCategories,
  expenseCategories,
  onPick,
}: {
  value: EffectiveQuickExpense;
  color: string;
  allCategories: CategoryRecord[];
  expenseCategories: CategoryRecord[];
  onPick: (categoryId: string | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const list = useMemo(
    () => filterExpenseCategories(query, expenseCategories),
    [query, expenseCategories],
  );
  const label = value.newCategoryName ?? value.category?.name ?? "Category";

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        render={
          <ChipTrigger
            tone={value.newCategoryName ? "new" : "default"}
            edited={value.categorySource === "manual"}
            aria-label={`Category: ${label}. Change category`}
          />
        }
      >
        <span
          className="size-2 rounded-full"
          style={{ background: value.newCategoryName ? "var(--primary)" : color }}
          aria-hidden="true"
        />
        {label}
        {value.newCategoryName ? (
          <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary uppercase">
            New
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 gap-1 p-1.5">
        <label className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && list[0]) {
                e.preventDefault();
                onPick(list[0].id);
                setOpen(false);
              }
            }}
            placeholder="Find a category"
            aria-label="Find a category"
            className="h-8 w-full rounded-lg border border-input bg-background pr-2 pl-8 text-sm outline-none focus-visible:border-ring"
          />
        </label>
        <div className="max-h-56 overflow-y-auto">
          {list.map((c) => {
            const idx = Math.max(0, allCategories.findIndex((x) => x.id === c.id));
            const dot = resolveCategoryColor(c.color, c.icon, idx);
            const Icon = getCategoryIcon(c.icon);
            const isSelected = !value.newCategoryName && value.category?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onPick(c.id);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
              >
                <span
                  className="flex size-6 items-center justify-center rounded-md"
                  style={{ background: `color-mix(in oklch, ${dot} 20%, transparent)`, color: dot }}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                <span className="flex-1 truncate">{c.name}</span>
                {isSelected ? (
                  <Check className="size-4 text-primary" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
          {list.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">
              No match. Type <code className="font-mono">#{query || "name"}</code> in
              the input to create it.
            </p>
          ) : null}
        </div>
        {value.categorySource === "manual" ? (
          <div className="border-t border-border pt-1">
            <ResetRow
              label="Use the category from what I typed"
              onClick={() => {
                onPick(undefined);
                setOpen(false);
              }}
            />
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function AccountChip({
  value,
  accounts,
  onPick,
}: {
  value: EffectiveQuickExpense;
  accounts: AccountRecord[];
  onPick: (accountId: string | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!value.account) return null;
  const meta = ACCOUNT_TYPE_META[value.account.type];
  const Icon = meta.icon;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <ChipTrigger
            edited={value.accountSource === "manual"}
            aria-label={`Account: ${value.account.name}. Change account`}
          />
        }
      >
        <Icon className="size-3.5" style={{ color: meta.color }} aria-hidden="true" />
        {value.account.name}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 gap-0.5 p-1.5">
        {accounts.map((a) => {
          const m = ACCOUNT_TYPE_META[a.type];
          const AIcon = m.icon;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                onPick(a.id);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
            >
              <span
                className="flex size-6 items-center justify-center rounded-md"
                style={{ background: `color-mix(in oklch, ${m.color} 20%, transparent)`, color: m.color }}
              >
                <AIcon className="size-3.5" aria-hidden="true" />
              </span>
              <span className="flex-1 truncate">{a.name}</span>
              {a.is_default ? (
                <span className="rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                  Default
                </span>
              ) : null}
              {value.account?.id === a.id ? (
                <Check className="size-4 text-primary" aria-hidden="true" />
              ) : (
                <span className="text-xs text-muted-foreground">{m.label}</span>
              )}
            </button>
          );
        })}
        {value.accountSource === "manual" ? (
          <div className="mt-1 border-t border-border pt-1">
            <ResetRow
              label="Use the account from what I typed"
              onClick={() => {
                onPick(undefined);
                setOpen(false);
              }}
            />
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

interface Insight {
  key: string;
  icon: ReactNode;
  text: ReactNode;
  tone?: "error";
}

function buildInsights(v: EffectiveQuickExpense, todayIso: string): Insight[] {
  const out: Insight[] = [];
  const iconCls = "size-3.5";

  if (v.isFutureDate) {
    out.push({
      key: "future",
      tone: "error",
      icon: <AlertTriangle className={iconCls} aria-hidden="true" />,
      text: "Future dates aren’t allowed. Pick a date on or before today.",
    });
  } else if (v.dateSource === "typed" && v.date?.rolledBack) {
    const d = isoToLocalDate(v.occurredOn);
    out.push({
      key: "rollback",
      icon: <History className={iconCls} aria-hidden="true" />,
      text: (
        <>
          Read as <strong className="font-medium text-foreground">{v.dateLabel}</strong>.{" "}
          {d.getFullYear() < Number(todayIso.slice(0, 4))
            ? `Dates without a year never land in the future, so it rolled back to ${d.getFullYear()}.`
            : "That day hasn’t come yet this month, so it’s last month’s."}
        </>
      ),
    });
  } else if (v.dateSource === "context") {
    out.push({
      key: "context",
      icon: <CalendarDays className={iconCls} aria-hidden="true" />,
      text: "Dated to the day you had selected. Type a date to change it.",
    });
  }

  if (v.newCategoryName) {
    out.push({
      key: "new-cat",
      icon: <Plus className={iconCls} aria-hidden="true" />,
      text: (
        <>
          A new category{" "}
          <strong className="font-medium text-foreground">“{v.newCategoryName}”</strong>{" "}
          will be created when you save.
        </>
      ),
    });
  } else if (v.categorySource === "learned" && v.categoryMatchedBy) {
    out.push({
      key: "learned",
      icon: <Sparkles className={iconCls} aria-hidden="true" />,
      text: (
        <>
          {v.category?.name} — you used it for “{v.categoryMatchedBy}” before.
        </>
      ),
    });
  } else if (v.categorySource === "keyword" && v.categoryMatchedBy) {
    out.push({
      key: "keyword",
      icon: <Sparkles className={iconCls} aria-hidden="true" />,
      text: (
        <>
          {v.category?.name} — matched from “{v.categoryMatchedBy}”.
        </>
      ),
    });
  } else if (v.categorySource === "fallback" && v.amount) {
    out.push({
      key: "fallback",
      icon: <Info className={iconCls} aria-hidden="true" />,
      text: (
        <>
          No category recognised, so it’ll go under {v.category?.name ?? "Other"}. Add{" "}
          <code className="font-mono">#category</code> or tap the chip.
        </>
      ),
    });
  }

  if (v.unmatchedMention) {
    out.push({
      key: "mention",
      icon: <Info className={iconCls} aria-hidden="true" />,
      text: (
        <>
          No account matches <code className="font-mono">@{v.unmatchedMention}</code>, so it’s
          using {v.account?.name}.
        </>
      ),
    });
  }

  return out;
}
