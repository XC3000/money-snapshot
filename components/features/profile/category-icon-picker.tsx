"use client";

import { useEffect, useMemo, useState } from "react";
import { Pipette, Search } from "lucide-react";
import {
  CATEGORY_ICON_GROUPS,
  CATEGORY_ICON_OPTIONS,
  type CategoryIconGroup,
} from "@/lib/format/icons";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

const DEFAULT_FALLBACK_HEX = "#0E6B53";

/**
 * Resolves any CSS color string (hex, var(--token), oklch(...)) to a 6-digit
 * uppercase hex string so <input type="color"> initializes to the rendered hue.
 */
export function resolveCssColorToHex(
  cssColor?: string | null,
  fallbackHex = DEFAULT_FALLBACK_HEX,
): string {
  if (!cssColor) return fallbackHex;
  const trimmed = cssColor.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (typeof document === "undefined") {
    return fallbackHex;
  }

  try {
    const probe = document.createElement("span");
    probe.style.color = trimmed;
    probe.style.display = "none";
    document.body.appendChild(probe);
    const computed = getComputedStyle(probe).color;
    probe.remove();

    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fallbackHex;
    ctx.fillStyle = computed;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    const toHex = (n: number) => n.toString(16).padStart(2, "0").toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  } catch {
    return fallbackHex;
  }
}

export function CategoryColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (hexColor: string) => void;
}) {
  const [hexText, setHexText] = useState(value.toUpperCase());

  useEffect(() => {
    setHexText(value.toUpperCase());
  }, [value]);

  function handleHexInputChange(raw: string) {
    const normalized = raw.startsWith("#") ? raw : `#${raw}`;
    setHexText(normalized.toUpperCase());
    if (/^#[0-9a-f]{6}$/i.test(normalized)) {
      onChange(normalized.toUpperCase());
    }
  }

  function handleHexBlur() {
    if (/^#[0-9a-f]{6}$/i.test(hexText)) {
      onChange(hexText.toUpperCase());
    } else {
      setHexText(value.toUpperCase());
    }
  }

  return (
    <div className="flex items-center gap-2.5">
      <label
        className="press relative flex h-10 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-input shadow-2xs focus-within:ring-3 focus-within:ring-ring/50"
        style={{ backgroundColor: value }}
        title="Pick custom color"
      >
        <input
          type="color"
          aria-label="Category color picker"
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : DEFAULT_FALLBACK_HEX}
          onChange={(e) => {
            const next = e.target.value.toUpperCase();
            setHexText(next);
            onChange(next);
          }}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
        <Pipette
          className="pointer-events-none size-4 text-white drop-shadow-xs"
          aria-hidden="true"
        />
      </label>

      <Input
        type="text"
        value={hexText}
        maxLength={7}
        aria-label="Hex color code"
        placeholder="#0E6B53"
        onChange={(e) => handleHexInputChange(e.target.value)}
        onBlur={handleHexBlur}
        className="h-10 flex-1 font-mono text-sm uppercase"
      />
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
          className="h-9 pl-8 text-xs"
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
                "press shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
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
        <p className="py-6 text-center text-xs text-muted-foreground">
          No icons matched &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        <div
          role="radiogroup"
          aria-label="Category icon"
          className="grid max-h-52 grid-cols-7 gap-1.5 overflow-y-auto p-0.5 sm:grid-cols-8"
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
