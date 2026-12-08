"use client";

import { useEffect, useState } from "react";
import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "cn";

type ThemeOption = "system" | "light" | "dark";

interface ThemeToggleProps {
  variant?: "compact" | "segmented";
  className?: string;
}

const OPTIONS: { id: ThemeOption; label: string; icon: typeof Sun }[] = [
  { id: "system", label: "System", icon: Laptop },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
];

/**
 * System / Light / Dark theme toggle using the View Transitions API to reveal
 * the new theme as an expanding circle (500ms) from the clicked button,
 * falling back to a 200ms cross-fade when unsupported or reduced motion is set.
 */
export function ThemeToggle({
  variant = "compact",
  className,
}: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentTheme = (mounted ? theme : "system") as ThemeOption;

  function applyThemeWithTransition(
    nextTheme: ThemeOption,
    originEl: HTMLElement | null,
  ) {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const startTransition =
      typeof document.startViewTransition === "function"
        ? document.startViewTransition.bind(document)
        : null;

    if (!prefersReduced && startTransition && originEl) {
      const rect = originEl.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      const transition = startTransition(() => {
        setTheme(nextTheme);
      });

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 500,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => {
          // Ignore transition cancellation
        });
      return;
    }

    document.documentElement.classList.add("theme-crossfade");
    setTheme(nextTheme);
    window.setTimeout(() => {
      document.documentElement.classList.remove("theme-crossfade");
    }, 220);
  }

  if (variant === "compact") {
    const nextMap: Record<ThemeOption, ThemeOption> = {
      system: "light",
      light: "dark",
      dark: "system",
    };
    const nextTheme = nextMap[currentTheme] ?? "dark";
    const activeOption =
      OPTIONS.find((item) => item.id === currentTheme) ?? OPTIONS[0];
    const Icon = activeOption.icon;

    return (
      <button
        type="button"
        onClick={(e) => applyThemeWithTransition(nextTheme, e.currentTarget)}
        aria-label={`Theme: ${activeOption.label}. Switch to ${nextTheme}`}
        title={`Theme: ${activeOption.label}`}
        className={cn(
          "raised inline-flex h-9 items-center gap-2 rounded-[var(--radius-chip)] px-3 text-xs font-medium text-ink transition-transform active:scale-[0.97]",
          className,
        )}
      >
        <Icon className="size-3.5 text-ink-2" aria-hidden="true" />
        <span>{mounted ? activeOption.label : "Theme"}</span>
      </button>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className={cn(
        "grid grid-cols-3 gap-1 rounded-[var(--radius-btn)] bg-surface-2 p-1",
        className,
      )}
    >
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = currentTheme === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${option.label} theme`}
            onClick={(e) => applyThemeWithTransition(option.id, e.currentTarget)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-[12px] px-2.5 py-2 text-xs font-medium transition-colors",
              active ? "raised text-ink" : "text-ink-2 hover:text-ink",
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
