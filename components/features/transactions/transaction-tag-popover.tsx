"use client";

import { useMemo, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { useQuickAdd } from "./quick-add-provider";

/**
 * Searchable, alphabetical category selector shown inside a Popover when the user
 * clicks a transaction's icon. Choosing a different or newly created tag triggers
 * the global confirmation popup before persisting.
 */
export function TransactionTagPopoverBody({
  tx,
  onClose,
}: {
  tx: TransactionRecord;
  onClose: () => void;
}) {
  const { categories, requestCategoryChange } = useQuickAdd();
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const kind = tx.kind === "income" ? "income" : "expense";

  const sortedCategories = useMemo(
    () =>
      categories
        .filter((c) => c.kind === kind)
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
        ),
    [categories, kind],
  );

  const colorIndexById = useMemo(() => {
    const map = new Map<string, number>();
    sortedCategories.forEach((c, idx) => map.set(c.id, idx));
    return map;
  }, [sortedCategories]);

  const trimmedQuery = query.trim();

  const exactMatch = useMemo(() => {
    if (!trimmedQuery) return null;
    const q = trimmedQuery.toLowerCase();
    return (
      sortedCategories.find((c) => c.name.trim().toLowerCase() === q) ?? null
    );
  }, [sortedCategories, trimmedQuery]);

  const visibleCategories = useMemo(() => {
    if (!trimmedQuery) return sortedCategories;
    const q = trimmedQuery.toLowerCase();
    const prefix: CategoryRecord[] = [];
    const substring: CategoryRecord[] = [];
    for (const cat of sortedCategories) {
      const lower = cat.name.toLowerCase();
      if (lower.startsWith(q)) prefix.push(cat);
      else if (lower.includes(q)) substring.push(cat);
    }
    return [...prefix, ...substring];
  }, [sortedCategories, trimmedQuery]);

  const showCreateOption = trimmedQuery.length > 0 && !exactMatch;
  const totalOptions = visibleCategories.length + (showCreateOption ? 1 : 0);
  const activeIndex =
    totalOptions === 0
      ? -1
      : Math.max(0, Math.min(highlightedIndex, totalOptions - 1));

  function pickExisting(cat: CategoryRecord) {
    onClose();
    if (cat.id === tx.category_id) return;
    requestCategoryChange({
      transaction: tx,
      nextCategory: cat,
    });
  }

  function pickCustom() {
    if (!trimmedQuery) return;
    onClose();
    requestCategoryChange({
      transaction: tx,
      nextCategory: null,
      customCategoryName: trimmedQuery,
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-xs font-semibold text-foreground">
          Update tag
        </span>
        <span className="truncate text-[11px] text-muted-foreground">
          {tx.title || "Transaction"}
        </span>
      </div>

      <div className="relative flex h-8.5 items-center rounded-lg border border-input bg-card px-2.5 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40 dark:bg-input/30">
        <Search
          className="mr-1.5 size-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="text"
          autoFocus
          value={query}
          maxLength={30}
          placeholder="Search or create tag…"
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightedIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && totalOptions > 0) {
              e.preventDefault();
              setHighlightedIndex((prev) => (prev + 1) % totalOptions);
            } else if (e.key === "ArrowUp" && totalOptions > 0) {
              e.preventDefault();
              setHighlightedIndex(
                (prev) => (prev - 1 + totalOptions) % totalOptions,
              );
            } else if (e.key === "Enter" && activeIndex >= 0) {
              e.preventDefault();
              if (activeIndex < visibleCategories.length) {
                pickExisting(visibleCategories[activeIndex]);
              } else if (showCreateOption) {
                pickCustom();
              }
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>

      <div
        role="listbox"
        aria-label="Category tags"
        className="flex max-h-56 flex-col gap-0.5 overflow-y-auto overscroll-contain"
      >
        {visibleCategories.map((cat, idx) => {
          const Icon = getCategoryIcon(cat.icon);
          const color = resolveCategoryColor(
            cat.color,
            cat.icon,
            colorIndexById.get(cat.id) ?? idx,
          );
          const isCurrent = cat.id === tx.category_id;
          const isHighlighted = idx === activeIndex;

          return (
            <button
              key={cat.id}
              type="button"
              role="option"
              aria-selected={isCurrent}
              onMouseEnter={() => setHighlightedIndex(idx)}
              onClick={() => pickExisting(cat)}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                isHighlighted
                  ? "bg-accent text-accent-foreground"
                  : "text-popover-foreground hover:bg-muted/70",
              )}
            >
              <span
                className="flex size-5 shrink-0 items-center justify-center rounded-md"
                style={{
                  background: `color-mix(in oklch, ${color} 18%, transparent)`,
                }}
                aria-hidden="true"
              >
                <Icon className="size-3 shrink-0" style={{ color }} />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {cat.name}
              </span>
              {isCurrent ? (
                <Check
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
              ) : null}
            </button>
          );
        })}

        {showCreateOption ? (
          <button
            type="button"
            role="option"
            aria-selected={false}
            onMouseEnter={() => setHighlightedIndex(visibleCategories.length)}
            onClick={pickCustom}
            className={cn(
              "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
              visibleCategories.length > 0 &&
                "mt-0.5 border-t border-border/70 pt-2",
              activeIndex === visibleCategories.length
                ? "bg-primary/12 text-foreground"
                : "text-foreground hover:bg-muted/70",
            )}
          >
            <span
              className="flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary"
              aria-hidden="true"
            >
              <Plus className="size-3" />
            </span>
            <span className="min-w-0 flex-1 truncate">
              Create{" "}
              <span className="font-semibold text-primary">
                &ldquo;{trimmedQuery}&rdquo;
              </span>
            </span>
          </button>
        ) : null}

        {totalOptions === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-muted-foreground">
            Type a tag name to create it.
          </p>
        ) : null}
      </div>
    </div>
  );
}
