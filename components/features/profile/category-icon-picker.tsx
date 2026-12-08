"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import {
  CATEGORY_ICON_GROUPS,
  CATEGORY_ICON_OPTIONS,
  CATEGORY_PALETTE,
  getCategoryIcon,
  type CategoryIconGroup,
} from "@/lib/format/icons";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function CategoryColorSwatches({
  value,
  onChange,
  size = "md",
}: {
  value: string;
  onChange: (color: string) => void;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Category color"
      className="grid max-w-56 grid-cols-8 gap-1.5"
    >
      {CATEGORY_PALETTE.map((swatch, idx) => {
        const selected = value === swatch;
        return (
          <button
            key={swatch}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`Color ${idx + 1}`}
            onClick={() => onChange(swatch)}
            className={cn(
              "press rounded-full transition-transform focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              size === "sm" ? "size-5" : "size-6",
              selected &&
                "ring-2 ring-foreground ring-offset-2 ring-offset-card",
            )}
            style={{ background: swatch }}
          />
        );
      })}
    </div>
  );
}

export function CategoryIconGrid({
  value,
  accentColor,
  onSelect,
}: {
  value: string;
  accentColor: string;
  onSelect: (iconKey: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<"all" | CategoryIconGroup>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORY_ICON_OPTIONS.filter((opt) => {
      if (group !== "all" && opt.group !== group) return false;
      if (!q) return true;
      return (
        opt.label.toLowerCase().includes(q) ||
        opt.key.toLowerCase().includes(q) ||
        opt.keywords.some((kw) => kw.includes(q))
      );
    });
  }, [query, group]);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${CATEGORY_ICON_OPTIONS.length} icons (chai, shirt, taxi…)`}
          aria-label="Search category icons"
          className="h-8 pl-8 text-xs"
        />
      </div>

      <div className="flex gap-1 overflow-x-auto pb-0.5">
        {CATEGORY_ICON_GROUPS.map((g) => {
          const active = group === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroup(g.id)}
              className={cn(
                "press shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {g.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">
          No icons matched &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        <div
          role="radiogroup"
          aria-label="Category icon"
          className="grid max-h-48 grid-cols-6 gap-1.5 overflow-y-auto p-0.5"
        >
          {filtered.map((opt) => {
            const Icon = opt.icon;
            const selected = value === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={opt.label}
                title={opt.label}
                onClick={() => onSelect(opt.key)}
                style={
                  selected
                    ? {
                        background: `color-mix(in oklch, ${accentColor} 22%, transparent)`,
                        color: accentColor,
                      }
                    : undefined
                }
                className={cn(
                  "press flex size-9 items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
                  selected && "border-foreground/30 ring-1 ring-foreground/30",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CategoryIconPickerPopover({
  value,
  accentColor,
  onChange,
}: {
  value: string;
  accentColor: string;
  onChange: (iconKey: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const SelectedIcon = getCategoryIcon(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Choose category icon"
        title="Choose icon"
        className="press flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span
          className="flex size-6 items-center justify-center rounded-md"
          style={{
            background: `color-mix(in oklch, ${accentColor} 20%, transparent)`,
            color: accentColor,
          }}
          aria-hidden="true"
        >
          <SelectedIcon className="size-3.5" />
        </span>
        <ChevronDown
          className="size-3.5 text-muted-foreground"
          aria-hidden="true"
        />
      </PopoverTrigger>

      <PopoverContent align="start" sideOffset={6} className="w-76 rounded-2xl p-3">
        <CategoryIconGrid
          value={value}
          accentColor={accentColor}
          onSelect={(iconKey) => {
            onChange(iconKey);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
