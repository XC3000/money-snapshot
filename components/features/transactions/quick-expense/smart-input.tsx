"use client";

import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { AtSign, Hash, Plus, Zap } from "lucide-react";
import { ACCOUNT_TYPE_META, getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import {
  filterAccounts,
  filterExpenseCategories,
  getActiveTrigger,
  toCategoryName,
  type QuickToken,
} from "@/lib/parsers/quick-expense";
import type { AccountRecord, CategoryRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";

export interface SmartInputHandle {
  focus: () => void;
  /** Replace the whole value and put the caret at the end. */
  setValueAndFocus: (value: string) => void;
}

interface SmartInputProps {
  value: string;
  onValueChange: (value: string) => void;
  tokens: QuickToken[];
  /** Colour for the #category token (resolved category colour). */
  categoryColor: string | null;
  /** All categories (for stable colour indices). */
  allCategories: CategoryRecord[];
  expenseCategories: CategoryRecord[];
  accounts: AccountRecord[];
  onSubmit: (options: { addAnother: boolean }) => void;
  onMultiLinePaste?: (rawText: string) => void;
  invalid?: boolean;
  describedBy?: string;
}

type Suggestion =
  | { kind: "category"; id: string; label: string; category: CategoryRecord }
  | { kind: "create"; id: string; label: string }
  | { kind: "account"; id: string; label: string; account: AccountRecord };

const LISTBOX_ID = "quick-expense-suggestions";

/**
 * A single-line "smart" field: an auto-growing textarea over a mirrored,
 * aria-hidden overlay that colours recognised tokens. Only colours (never
 * padding / weight) change in the overlay so glyphs stay perfectly aligned.
 */
export const SmartInput = forwardRef<SmartInputHandle, SmartInputProps>(
  function SmartInput(
    {
      value,
      onValueChange,
      tokens,
      categoryColor,
      allCategories,
      expenseCategories,
      accounts,
      onSubmit,
      onMultiLinePaste,
      invalid,
      describedBy,
    },
    ref,
  ) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const overlayRef = useRef<HTMLDivElement>(null);
    const [caret, setCaret] = useState(0);
    const [dismissedAt, setDismissedAt] = useState<number | null>(null);
    const [highlighted, setHighlighted] = useState(0);

    function placeCaret(pos: number) {
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(pos, pos);
        setCaret(pos);
      });
    }

    useImperativeHandle(ref, () => ({
      focus: () => textareaRef.current?.focus(),
      setValueAndFocus: (next: string) => {
        onValueChange(next);
        setDismissedAt(null);
        placeCaret(next.length);
      },
    }));

    // Auto-grow (1–3 lines), keep overlay scroll in sync.
    useLayoutEffect(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
      if (overlayRef.current) overlayRef.current.scrollTop = el.scrollTop;
    }, [value]);

    const active = useMemo(() => getActiveTrigger(value, caret), [value, caret]);

    const suggestions = useMemo<Suggestion[]>(() => {
      if (!active || dismissedAt === active.start) return [];
      if (active.trigger === "#") {
        const list: Suggestion[] = filterExpenseCategories(
          active.query,
          expenseCategories,
        )
          .slice(0, 7)
          .map((c) => ({ kind: "category", id: `qs-cat-${c.id}`, label: c.name, category: c }));
        const q = active.query.trim();
        const exact = expenseCategories.some(
          (c) => c.name.trim().toLowerCase() === q.toLowerCase(),
        );
        if (q && !exact) {
          list.push({ kind: "create", id: "qs-create", label: toCategoryName(q) });
        }
        return list;
      }
      return filterAccounts(active.query, accounts)
        .slice(0, 6)
        .map((a) => ({ kind: "account", id: `qs-acc-${a.id}`, label: a.name, account: a }));
    }, [active, dismissedAt, expenseCategories, accounts]);

    const open = suggestions.length > 0;
    const activeIdx = open ? highlighted % suggestions.length : 0;

    function apply(s: Suggestion) {
      if (!active) return;
      const trigger = s.kind === "account" ? "@" : "#";
      // "Create" keeps the raw tag so it stays unmatched and is created on save.
      const insert = `${trigger}${s.kind === "create" ? active.query : s.label} `;
      const before = value.slice(0, active.start);
      const after = value.slice(active.end).replace(/^\S*\s*/, "");
      const next = `${before}${insert}${after}`;
      onValueChange(next);
      setHighlighted(0);
      setDismissedAt(null);
      placeCaret(before.length + insert.length);
    }

    function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
      if (open) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setHighlighted((i) => (i + 1) % suggestions.length);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setHighlighted((i) => (i - 1 + suggestions.length) % suggestions.length);
          return;
        }
        if ((e.key === "Enter" && !e.metaKey && !e.ctrlKey) || e.key === "Tab") {
          e.preventDefault();
          const chosen = suggestions[activeIdx];
          if (chosen) apply(chosen);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          if (active) setDismissedAt(active.start);
          return;
        }
      }
      if (e.key === "Enter") {
        // Single-line by intent: Enter saves, ⌘/Ctrl+Enter saves & adds another.
        e.preventDefault();
        if (!e.nativeEvent.isComposing) {
          onSubmit({ addAnother: e.metaKey || e.ctrlKey });
        }
      }
    }

    const syncCaret = (el: HTMLTextAreaElement) =>
      setCaret(el.selectionStart ?? el.value.length);

    return (
      <div className="relative">
        <div
          className={cn(
            "relative rounded-2xl border bg-background transition-colors focus-within:ring-3",
            invalid
              ? "border-destructive/60 focus-within:ring-destructive/20"
              : "border-input focus-within:border-ring focus-within:ring-ring/40",
          )}
        >
          <Zap
            className="pointer-events-none absolute top-[15px] left-3.5 size-4 text-expense"
            aria-hidden="true"
          />
          <div
            ref={overlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden py-3 pr-3.5 pl-10 text-base leading-6 break-words whitespace-pre-wrap text-foreground"
          >
            <HighlightedText value={value} tokens={tokens} categoryColor={categoryColor} />
            {/* Trailing space keeps the overlay height in step with a trailing newline/caret. */}
            {"​"}
          </div>
          <textarea
            ref={textareaRef}
            id="quick-expense-input"
            rows={1}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="sentences"
            spellCheck={false}
            enterKeyHint="done"
            value={value}
            placeholder="450 swiggy dinner yesterday"
            role="combobox"
            aria-label="Describe the expense"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={open ? LISTBOX_ID : undefined}
            aria-activedescendant={open ? suggestions[activeIdx]?.id : undefined}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(e) => {
              const next = e.target.value.replace(/[\r\n]+/g, " ");
              onValueChange(next);
              setCaret(e.target.selectionStart ?? next.length);
              setDismissedAt(null);
              setHighlighted(0);
            }}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text/plain");
              if (text && /[\r\n]/.test(text)) {
                onMultiLinePaste?.(text);
              }
            }}
            onSelect={(e) => syncCaret(e.currentTarget)}
            onClick={(e) => syncCaret(e.currentTarget)}
            onKeyUp={(e) => syncCaret(e.currentTarget)}
            onScroll={(e) => {
              if (overlayRef.current) {
                overlayRef.current.scrollTop = e.currentTarget.scrollTop;
              }
            }}
            onKeyDown={handleKeyDown}
            className="relative block max-h-[132px] min-h-12 w-full resize-none overflow-y-auto bg-transparent py-3 pr-3.5 pl-10 text-base leading-6 break-words text-transparent caret-foreground outline-none selection:bg-primary/25 selection:text-transparent placeholder:text-muted-foreground/60"
          />
        </div>

        {open ? (
          <div
            id={LISTBOX_ID}
            role="listbox"
            aria-label={active?.trigger === "@" ? "Accounts" : "Categories"}
            className="absolute top-full right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground inset-shadow-edge shadow-lg dark:shadow-black/40"
          >
            <p className="flex items-center gap-1.5 px-2 pt-1 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              {active?.trigger === "@" ? (
                <AtSign className="size-3" aria-hidden="true" />
              ) : (
                <Hash className="size-3" aria-hidden="true" />
              )}
              {active?.trigger === "@" ? "Account" : "Category"}
              <span className="ml-auto font-normal tracking-normal normal-case">
                ↑↓ · Enter to pick
              </span>
            </p>
            {suggestions.map((s, index) => (
              <SuggestionRow
                key={s.id}
                suggestion={s}
                active={index === activeIdx}
                allCategories={allCategories}
                onPick={() => apply(s)}
                onHover={() => setHighlighted(index)}
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  },
);

function HighlightedText({
  value,
  tokens,
  categoryColor,
}: {
  value: string;
  tokens: QuickToken[];
  categoryColor: string | null;
}) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  tokens.forEach((t, i) => {
    if (t.start < cursor) return;
    if (t.start > cursor) parts.push(value.slice(cursor, t.start));
    const text = value.slice(t.start, t.end);
    if (t.type === "separator") {
      parts.push(
        <span key={i} className="text-muted-foreground/70">
          {text}
        </span>,
      );
      // Everything after the separator is the description.
      parts.push(
        <span key={`${i}-desc`} className="text-muted-foreground">
          {value.slice(t.end)}
        </span>,
      );
      cursor = value.length;
      return;
    }
    parts.push(
      <span
        key={i}
        className={cn("rounded-[5px] box-decoration-clone", TOKEN_CLASS[t.type])}
        style={
          t.type === "category" && categoryColor
            ? {
                color: categoryColor,
                background: `color-mix(in oklch, ${categoryColor} 16%, transparent)`,
                boxShadow: `0 0 0 2px color-mix(in oklch, ${categoryColor} 16%, transparent)`,
              }
            : undefined
        }
      >
        {text}
      </span>,
    );
    cursor = t.end;
  });
  if (cursor < value.length) parts.push(value.slice(cursor));
  return <>{parts}</>;
}

// Colour + background + box-shadow only: no padding/weight, so widths never shift.
const TOKEN_CLASS: Record<QuickToken["type"], string> = {
  amount: "bg-expense/14 text-expense shadow-[0_0_0_2px_color-mix(in_oklch,var(--expense)_14%,transparent)]",
  date: "bg-primary/12 text-primary shadow-[0_0_0_2px_color-mix(in_oklch,var(--primary)_12%,transparent)]",
  category: "bg-secondary text-secondary-foreground",
  account: "bg-chart-4/14 text-chart-4 shadow-[0_0_0_2px_color-mix(in_oklch,var(--chart-4)_14%,transparent)]",
  keyword: "underline decoration-dotted decoration-muted-foreground/70 underline-offset-4",
  separator: "",
};

function SuggestionRow({
  suggestion: s,
  active,
  allCategories,
  onPick,
  onHover,
}: {
  suggestion: Suggestion;
  active: boolean;
  allCategories: CategoryRecord[];
  onPick: () => void;
  onHover: () => void;
}) {
  let icon: ReactNode;
  let trailing: ReactNode = null;

  if (s.kind === "category") {
    const idx = Math.max(0, allCategories.findIndex((c) => c.id === s.category.id));
    const color = resolveCategoryColor(s.category.color, s.category.icon, idx);
    const Icon = getCategoryIcon(s.category.icon);
    icon = (
      <span
        className="flex size-6 items-center justify-center rounded-md"
        style={{ background: `color-mix(in oklch, ${color} 20%, transparent)`, color }}
      >
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
    );
  } else if (s.kind === "account") {
    const meta = ACCOUNT_TYPE_META[s.account.type];
    const Icon = meta.icon;
    icon = (
      <span
        className="flex size-6 items-center justify-center rounded-md"
        style={{ background: `color-mix(in oklch, ${meta.color} 20%, transparent)`, color: meta.color }}
      >
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
    );
    trailing = <span className="text-xs text-muted-foreground">{meta.label}</span>;
  } else {
    icon = (
      <span className="flex size-6 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">
        <Plus className="size-3.5" aria-hidden="true" />
      </span>
    );
    trailing = <span className="text-xs text-muted-foreground">New category</span>;
  }

  return (
    <div
      id={s.id}
      role="option"
      aria-selected={active}
      onMouseDown={(e) => e.preventDefault()}
      onMouseMove={onHover}
      onClick={onPick}
      className={cn(
        "flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors",
        active ? "bg-secondary text-secondary-foreground" : "hover:bg-muted",
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        {icon}
        <span className="truncate font-medium">
          {s.kind === "create" ? `Create “${s.label}”` : s.label}
        </span>
      </span>
      {trailing}
    </div>
  );
}
