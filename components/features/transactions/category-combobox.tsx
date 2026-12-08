"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Sparkles, Tag, X } from "lucide-react";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { getCategoryIcon, resolveCategoryColor } from "@/lib/format/icons";
import type { CategoryRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";

interface CategoryComboboxProps {
  id?: string;
  kind: "expense" | "income";
  categories: CategoryRecord[];
  selectedCategoryId: string;
  customCategoryName: string;
  onChange: (next: { categoryId: string; customCategoryName: string }) => void;
  placeholder?: string;
  maxLength?: number;
  className?: string;
}

/**
 * Alphabetical category autofill dropdown supporting instant search,
 * keyboard navigation, and inline creation of brand-new categories.
 */
export function CategoryCombobox({
  id,
  kind,
  categories,
  selectedCategoryId,
  customCategoryName,
  onChange,
  placeholder = "Select or type a category…",
  maxLength = 30,
  className,
}: CategoryComboboxProps) {
  const listboxId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const [open, setOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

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

  const selectedCategory = useMemo(
    () => sortedCategories.find((c) => c.id === selectedCategoryId) ?? null,
    [sortedCategories, selectedCategoryId],
  );

  const inputValue = selectedCategory
    ? selectedCategory.name
    : customCategoryName;
  const trimmedQuery = inputValue.trim();

  const exactMatch = useMemo(() => {
    if (!trimmedQuery) return null;
    const q = trimmedQuery.toLowerCase();
    return (
      sortedCategories.find((c) => c.name.trim().toLowerCase() === q) ?? null
    );
  }, [sortedCategories, trimmedQuery]);

  const visibleCategories = useMemo(() => {
    if (!isFiltering || !trimmedQuery) {
      return sortedCategories;
    }
    const q = trimmedQuery.toLowerCase();
    const prefixMatches: CategoryRecord[] = [];
    const substringMatches: CategoryRecord[] = [];

    for (const cat of sortedCategories) {
      const nameLower = cat.name.toLowerCase();
      if (nameLower.startsWith(q)) {
        prefixMatches.push(cat);
      } else if (nameLower.includes(q)) {
        substringMatches.push(cat);
      }
    }

    return [...prefixMatches, ...substringMatches];
  }, [isFiltering, sortedCategories, trimmedQuery]);

  const showCreateOption = trimmedQuery.length > 0 && !exactMatch;
  const totalOptions = visibleCategories.length + (showCreateOption ? 1 : 0);
  const activeIndex =
    totalOptions === 0
      ? -1
      : Math.max(0, Math.min(highlightedIndex, totalOptions - 1));

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = optionRefs.current.get(activeIndex);
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  function openDropdown() {
    setIsFiltering(false);
    const selectedIdx = selectedCategory
      ? sortedCategories.findIndex((c) => c.id === selectedCategory.id)
      : 0;
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    setOpen(true);
  }

  function handleSelectCategory(cat: CategoryRecord) {
    onChange({ categoryId: cat.id, customCategoryName: "" });
    setIsFiltering(false);
    setOpen(false);
  }

  function handleSelectCreate() {
    if (!trimmedQuery) return;
    onChange({ categoryId: "", customCategoryName: trimmedQuery });
    setIsFiltering(false);
    setOpen(false);
  }

  function handleClear() {
    onChange({ categoryId: "", customCategoryName: "" });
    setIsFiltering(false);
    setHighlightedIndex(0);
    setOpen(true);
    inputRef.current?.focus();
  }

  function handleInputChange(nextRaw: string) {
    const exactUntrimmed = nextRaw
      ? sortedCategories.find(
          (c) => c.name.toLowerCase() === nextRaw.toLowerCase(),
        )
      : null;

    if (exactUntrimmed) {
      onChange({ categoryId: exactUntrimmed.id, customCategoryName: "" });
    } else {
      onChange({ categoryId: "", customCategoryName: nextRaw });
    }

    setIsFiltering(true);
    setHighlightedIndex(0);
    if (!open) setOpen(true);
  }

  const LeadingIcon = selectedCategory
    ? getCategoryIcon(selectedCategory.icon)
    : showCreateOption
      ? Sparkles
      : Tag;
  const leadingColor = selectedCategory
    ? resolveCategoryColor(
        selectedCategory.color,
        selectedCategory.icon,
        colorIndexById.get(selectedCategory.id) ?? 0,
      )
    : undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Popover
        modal={false}
        open={open}
        onOpenChange={(nextOpen, details) => {
          const target = (
            details?.event as { target?: EventTarget | null } | undefined
          )?.target;
          if (
            !nextOpen &&
            target instanceof Node &&
            anchorRef.current?.contains(target)
          ) {
            return;
          }
          setOpen(nextOpen);
          if (!nextOpen) {
            setIsFiltering(false);
          }
        }}
      >
        <div
          ref={anchorRef}
          className="relative flex h-10 w-full items-center rounded-xl border border-input bg-card transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30"
        >
          <span
            className="pointer-events-none flex size-9 shrink-0 items-center justify-center"
            aria-hidden="true"
          >
            <LeadingIcon
              className={cn(
                "size-4",
                showCreateOption && !selectedCategory
                  ? "text-primary"
                  : !selectedCategory && "text-muted-foreground",
              )}
              style={leadingColor ? { color: leadingColor } : undefined}
            />
          </span>

          <input
            ref={inputRef}
            id={id}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              open && activeIndex >= 0
                ? `${listboxId}-opt-${activeIndex}`
                : undefined
            }
            value={inputValue}
            maxLength={maxLength}
            placeholder={placeholder}
            autoComplete="off"
            onFocus={() => {
              if (!open) openDropdown();
            }}
            onClick={() => {
              if (!open) openDropdown();
            }}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                if (!open) {
                  openDropdown();
                  return;
                }
                if (totalOptions > 0) {
                  setHighlightedIndex((prev) => (prev + 1) % totalOptions);
                }
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                if (!open) {
                  openDropdown();
                  return;
                }
                if (totalOptions > 0) {
                  setHighlightedIndex(
                    (prev) => (prev - 1 + totalOptions) % totalOptions,
                  );
                }
              } else if (e.key === "Enter" && open) {
                e.preventDefault();
                if (activeIndex >= 0 && activeIndex < visibleCategories.length) {
                  handleSelectCategory(visibleCategories[activeIndex]);
                } else if (
                  showCreateOption &&
                  activeIndex === visibleCategories.length
                ) {
                  handleSelectCreate();
                } else {
                  setOpen(false);
                }
              } else if (e.key === "Escape" && open) {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                setIsFiltering(false);
              }
            }}
            className="h-full min-w-0 flex-1 bg-transparent pr-1 text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />

          {showCreateOption ? (
            <span className="mr-1 shrink-0 rounded-full bg-primary/12 px-2 py-0.5 text-[11px] font-medium text-primary">
              New
            </span>
          ) : null}

          {inputValue.length > 0 ? (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Clear category"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}

          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? "Hide categories" : "Show all categories"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (open) {
                setOpen(false);
                setIsFiltering(false);
              } else {
                openDropdown();
                inputRef.current?.focus();
              }
            }}
            className="mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ChevronDown
              className={cn(
                "size-4 transition-transform duration-150",
                open && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
        </div>

        <PopoverContent
          anchor={anchorRef}
          align="start"
          sideOffset={6}
          initialFocus={false}
          finalFocus={false}
          className="w-(--anchor-width) gap-0 p-1"
        >
          <div
            id={listboxId}
            role="listbox"
            aria-label={`${kind === "income" ? "Income" : "Expense"} categories`}
            className="flex max-h-60 flex-col gap-0.5 overflow-y-auto overscroll-contain p-0.5"
          >
            {visibleCategories.map((cat, idx) => {
              const Icon = getCategoryIcon(cat.icon);
              const dotColor = resolveCategoryColor(
                cat.color,
                cat.icon,
                colorIndexById.get(cat.id) ?? idx,
              );
              const isSelected = cat.id === selectedCategory?.id;
              const isHighlighted = idx === activeIndex;

              return (
                <button
                  key={cat.id}
                  ref={(node) => {
                    if (node) optionRefs.current.set(idx, node);
                    else optionRefs.current.delete(idx);
                  }}
                  id={`${listboxId}-opt-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => handleSelectCategory(cat)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                    isHighlighted
                      ? "bg-accent text-accent-foreground"
                      : "text-popover-foreground hover:bg-muted/70",
                  )}
                >
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-md"
                    style={{
                      background: `color-mix(in oklch, ${dotColor} 18%, transparent)`,
                    }}
                    aria-hidden="true"
                  >
                    <Icon
                      className="size-3.5 shrink-0"
                      style={{ color: dotColor }}
                    />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {cat.name}
                  </span>
                  {isSelected ? (
                    <Check
                      className="size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}

            {showCreateOption ? (
              <button
                ref={(node) => {
                  const createIdx = visibleCategories.length;
                  if (node) optionRefs.current.set(createIdx, node);
                  else optionRefs.current.delete(createIdx);
                }}
                id={`${listboxId}-opt-${visibleCategories.length}`}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() =>
                  setHighlightedIndex(visibleCategories.length)
                }
                onClick={handleSelectCreate}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                  visibleCategories.length > 0 && "mt-0.5 border-t border-border/70 pt-2.5",
                  activeIndex === visibleCategories.length
                    ? "bg-primary/12 text-foreground"
                    : "text-foreground hover:bg-muted/70",
                )}
              >
                <span
                  className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary"
                  aria-hidden="true"
                >
                  <Plus className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  Create{" "}
                  <span className="font-semibold text-primary">
                    &ldquo;{trimmedQuery}&rdquo;
                  </span>
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  New {kind}
                </span>
              </button>
            ) : null}

            {totalOptions === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                No categories yet — type a name above to create one.
              </p>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>

      {showCreateOption ? (
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
          <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
          Will auto-add &ldquo;{trimmedQuery}&rdquo; as a new{" "}
          {kind === "income" ? "income" : "expense"} category on save
        </p>
      ) : null}
    </div>
  );
}
