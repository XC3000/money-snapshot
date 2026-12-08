"use client";

import { motion, useReducedMotion } from "motion/react";
import { cn } from "cn";
import { VAULT_PRESS_SPRING, VAULT_REDUCED_TRANSITION } from "@/lib/motion";

interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

/**
 * Tactile Vault pill chip (`--radius-chip`) used for category selectors and filters.
 */
export function Chip({
  selected = false,
  className,
  children,
  ...props
}: ChipProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
      transition={
        prefersReducedMotion ? VAULT_REDUCED_TRANSITION : VAULT_PRESS_SPRING
      }
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] border px-3.5 py-1.5 text-xs font-medium transition-colors",
        selected
          ? "border-gold/60 bg-gold-soft text-ink"
          : "border-line bg-surface-3 text-ink-2 hover:text-ink",
        className,
      )}
      {...(props as React.ComponentProps<typeof motion.button>)}
    >
      {children}
    </motion.button>
  );
}
