"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  ClipboardPaste,
  CornerDownLeft,
  Filter,
  History,
  Inbox,
  LayoutGrid,
  Monitor,
  Moon,
  Percent,
  PiggyBank,
  Plus,
  Search,
  Sun,
  Tag,
  UserRound,
  Users,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { applyThemeWithTransition } from "@/components/ui/theme-toggle";
import {
  buildCommandItems,
  buildTransactionSearchCommand,
  filterAndGroupCommands,
  type CommandIconName,
  type CommandItem,
} from "@/lib/command-palette/commands";
import { resolveCategoryColor } from "@/lib/format/icons";
import { VAULT_REDUCED_TRANSITION, VAULT_SHEET_SPRING } from "@/lib/motion";
import { cn } from "@/lib/utils";

const ICONS: Record<CommandIconName, LucideIcon> = {
  zap: Zap,
  plus: Plus,
  "arrow-up-right": ArrowUpRight,
  "arrow-down-left": ArrowDownLeft,
  "arrow-left-right": ArrowLeftRight,
  "layout-grid": LayoutGrid,
  "calendar-days": CalendarDays,
  "piggy-bank": PiggyBank,
  wallet: Wallet,
  users: Users,
  inbox: Inbox,
  percent: Percent,
  "clipboard-paste": ClipboardPaste,
  history: History,
  "user-round": UserRound,
  tag: Tag,
  filter: Filter,
  sun: Sun,
  moon: Moon,
  monitor: Monitor,
  search: Search,
};

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Global `⌘K` / `Ctrl+K` command palette for navigating pages, launching quick
 * actions, jumping to people/accounts/categories, searching transactions, and
 * switching themes — adapted for both desktop keyboards and mobile touchscreens.
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const { accounts, categories, people, openNew, openQuickExpense } =
    useQuickAdd();

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useId();

  const allItems = useMemo(
    () => buildCommandItems({ accounts, categories, people }),
    [accounts, categories, people],
  );

  const { sections, fallbackSearch } = useMemo(() => {
    const grouped = filterAndGroupCommands(allItems, query);
    const searchFallback = buildTransactionSearchCommand(query);
    return {
      sections: grouped.sections,
      fallbackSearch: searchFallback,
    };
  }, [allItems, query]);

  const flatItems = useMemo(
    () =>
      fallbackSearch
        ? [...sections.flatMap((s) => s.items), fallbackSearch]
        : sections.flatMap((s) => s.items),
    [sections, fallbackSearch],
  );

  const clampedIndex =
    flatItems.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), flatItems.length - 1);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open || clampedIndex < 0) return;
    optionRefs.current[clampedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, clampedIndex]);

  const runCommand = useCallback(
    (
      item: CommandItem,
      origin?: { x: number; y: number },
    ) => {
      onOpenChange(false);
      const act = item.action;
      if (act.type === "quick-expense") {
        openQuickExpense();
        return;
      }
      if (act.type === "add-transaction") {
        openNew(act.kind);
        return;
      }
      if (act.type === "navigate") {
        router.push(act.href);
        return;
      }
      if (act.type === "search-transactions") {
        router.push(
          `/transactions?q=${encodeURIComponent(act.query)}&scope=all`,
        );
        return;
      }
      if (act.type === "theme") {
        const nextTheme =
          act.mode === "toggle"
            ? resolvedTheme === "dark"
              ? "light"
              : "dark"
            : act.mode;
        applyThemeWithTransition(nextTheme, origin)(setTheme);
      }
    },
    [onOpenChange, openQuickExpense, openNew, router, resolvedTheme, setTheme],
  );

  function handleInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (flatItems.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flatItems.length === 0) return;
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      if (flatItems.length > 0) setActiveIndex(flatItems.length - 1);
      return;
    }
    if (e.key === "Enter") {
      const target = flatItems[clampedIndex];
      if (!target) return;
      e.preventDefault();
      runCommand(target);
      return;
    }
    if (e.key === "Escape" && query.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      setQuery("");
      setActiveIndex(0);
    }
  }

  function handleOptionClick(
    e: MouseEvent<HTMLButtonElement>,
    item: CommandItem,
  ) {
    runCommand(item, { x: e.clientX, y: e.clientY });
  }

  let runningIndex = -1;
  const activeOptionId =
    clampedIndex >= 0 && flatItems[clampedIndex]
      ? `${listboxId}-opt-${flatItems[clampedIndex].id}`
      : undefined;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence
        onExitComplete={() => {
          setQuery("");
          setActiveIndex(0);
        }}
      >
        {open ? (
          <DialogPrimitive.Portal keepMounted>
            <DialogPrimitive.Backdrop
              render={
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={VAULT_REDUCED_TRANSITION}
                  className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-xs dark:bg-black/60"
                />
              }
            />
            <DialogPrimitive.Popup
              initialFocus={inputRef}
              render={
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.97, y: -8 }
                  }
                  animate={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 1, scale: 1, y: 0 }
                  }
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.97, y: -8 }
                  }
                  transition={
                    prefersReducedMotion
                      ? VAULT_REDUCED_TRANSITION
                      : VAULT_SHEET_SPRING
                  }
                  className="fixed inset-x-3 top-3 z-[70] flex max-h-[min(34rem,calc(100dvh-1.5rem))] flex-col overflow-hidden rounded-3xl border border-border bg-card text-card-foreground inset-shadow-edge shadow-xl outline-none dark:shadow-black/50 sm:inset-x-auto sm:top-[14vh] sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-x-1/2"
                />
              }
            >
              <DialogPrimitive.Title className="sr-only">
                Quick command palette
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                Search pages, quick actions, people, accounts, categories, or transactions.
              </DialogPrimitive.Description>

              {/* Pinned search bar */}
              <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
                <Search
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  ref={inputRef}
                  type="text"
                  role="combobox"
                  aria-expanded={true}
                  aria-controls={listboxId}
                  aria-activedescendant={activeOptionId}
                  aria-autocomplete="list"
                  aria-label="Type a command or search"
                  placeholder="Jump to page, action, person, or search…"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleInputKeyDown}
                  className="min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-sm"
                />
                {query.length > 0 ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      setActiveIndex(0);
                      inputRef.current?.focus();
                    }}
                    className="press flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
                <DialogPrimitive.Close
                  aria-label="Close command palette"
                  className="press flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground sm:hidden"
                >
                  <X className="size-4" aria-hidden="true" />
                </DialogPrimitive.Close>
              </div>

              {/* Scrollable command list */}
              <div
                id={listboxId}
                role="listbox"
                aria-label="Commands"
                className="flex-1 overflow-y-auto overscroll-contain p-2"
              >
                {sections.map((section) => (
                  <div key={section.group} className="mb-2 last:mb-0">
                    <div className="px-3 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      {section.label}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {section.items.map((item) => {
                        runningIndex += 1;
                        const idx = runningIndex;
                        const isActive = idx === clampedIndex;
                        const Icon = ICONS[item.icon];
                        const categoryColor = item.accentColor
                          ? resolveCategoryColor(item.accentColor)
                          : null;

                        return (
                          <button
                            key={item.id}
                            ref={(el) => {
                              optionRefs.current[idx] = el;
                            }}
                            id={`${listboxId}-opt-${item.id}`}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={(e) => handleOptionClick(e, item)}
                            className={cn(
                              "press flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors focus:outline-none",
                              isActive
                                ? "bg-primary/10 text-foreground"
                                : "text-foreground hover:bg-muted/70",
                            )}
                          >
                            <span
                              className={cn(
                                "flex size-8 shrink-0 items-center justify-center rounded-xl transition-colors",
                                isActive
                                  ? "bg-primary/15 text-primary"
                                  : "bg-muted text-muted-foreground",
                              )}
                              aria-hidden="true"
                            >
                              {categoryColor ? (
                                <span
                                  className="size-2.5 rounded-full"
                                  style={{ backgroundColor: categoryColor }}
                                />
                              ) : (
                                <Icon className="size-4" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">
                                {item.title}
                              </span>
                              {item.subtitle ? (
                                <span className="block truncate text-xs text-muted-foreground">
                                  {item.subtitle}
                                </span>
                              ) : null}
                            </span>
                            {item.shortcut ? (
                              <kbd className="hidden shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground sm:inline-flex">
                                {item.shortcut}
                              </kbd>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {fallbackSearch ? (() => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  const isActive = idx === clampedIndex;
                  return (
                    <div className="mt-1 border-t border-border pt-2">
                      <button
                        ref={(el) => {
                          optionRefs.current[idx] = el;
                        }}
                        id={`${listboxId}-opt-${fallbackSearch.id}`}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={(e) => handleOptionClick(e, fallbackSearch)}
                        className={cn(
                          "press flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors focus:outline-none",
                          isActive
                            ? "bg-primary/10 text-foreground"
                            : "text-foreground hover:bg-muted/70",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-xl transition-colors",
                            isActive
                              ? "bg-primary/15 text-primary"
                              : "bg-muted text-muted-foreground",
                          )}
                          aria-hidden="true"
                        >
                          <Search className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {fallbackSearch.title}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {fallbackSearch.subtitle}
                          </span>
                        </span>
                        <CornerDownLeft
                          className="hidden size-3.5 shrink-0 text-muted-foreground sm:inline-flex"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  );
                })() : null}
              </div>

              {/* Desktop keyboard hint footer */}
              <div className="hidden items-center justify-between border-t border-border bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground sm:flex">
                <span className="flex items-center gap-3">
                  <span>
                    <kbd className="rounded border border-border bg-card px-1 py-0.5 font-sans">
                      ↑↓
                    </kbd>{" "}
                    Navigate
                  </span>
                  <span>
                    <kbd className="rounded border border-border bg-card px-1 py-0.5 font-sans">
                      ↵
                    </kbd>{" "}
                    Run
                  </span>
                  <span>
                    <kbd className="rounded border border-border bg-card px-1 py-0.5 font-sans">
                      Esc
                    </kbd>{" "}
                    Close
                  </span>
                </span>
                <span>Paisa Quick Command</span>
              </div>
            </DialogPrimitive.Popup>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
