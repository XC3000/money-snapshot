"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState, type MouseEvent } from "react";
import { cn } from "@/lib/utils";

type ThemeChoice = "system" | "light" | "dark";

export function applyThemeWithTransition(
  next: string,
  origin?: { x: number; y: number },
) {
  return (setTheme: (t: string) => void) => {
    const startTransition =
      typeof document.startViewTransition === "function"
        ? document.startViewTransition.bind(document)
        : null;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (!startTransition || reduce) {
      setTheme(next);
      return;
    }

    const x = origin?.x ?? window.innerWidth / 2;
    const y = origin?.y ?? window.innerHeight / 2;
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );
    const transition = startTransition(() => setTheme(next));
    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${radius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 550,
            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {
        // Ignore transition cancellation
      });
  };
}

export function ThemeToggle({
  variant = "compact",
  className,
}: {
  variant?: "compact" | "segmented";
  className?: string;
}) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (variant === "segmented") {
    const current = (mounted ? theme : "system") as ThemeChoice;
    const options: { id: ThemeChoice; label: string }[] = [
      { id: "system", label: "System" },
      { id: "light", label: "Light" },
      { id: "dark", label: "Dark" },
    ];

    return (
      <div
        role="radiogroup"
        aria-label="Color theme"
        className={cn("flex gap-1 rounded-xl bg-muted p-1", className)}
      >
        {options.map((opt) => {
          const active = current === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={(e) =>
                applyThemeWithTransition(opt.id, {
                  x: e.clientX,
                  y: e.clientY,
                })(setTheme)
              }
              className={cn(
                "press flex-1 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                active && "bg-card text-foreground shadow-sm",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  }

  const toggle = (e: MouseEvent<HTMLButtonElement>) => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    applyThemeWithTransition(next, { x: e.clientX, y: e.clientY })(setTheme);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle dark mode"
      className={cn(
        "press relative inline-flex size-9 items-center justify-center overflow-hidden rounded-full border border-border bg-card text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        className,
      )}
    >
      <Sun className="size-4 rotate-0 scale-100 transition-transform duration-500 dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute size-4 rotate-90 scale-0 transition-transform duration-500 dark:rotate-0 dark:scale-100" />
    </button>
  );
}
