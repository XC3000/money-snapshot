"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "cn";
import {
  VAULT_CARD_DURATION,
  VAULT_EASE_OUT_SOFT,
  VAULT_PRESS_SPRING,
  VAULT_REDUCED_TRANSITION,
} from "@/lib/motion";

interface EmptyStateProps {
  message: string;
  ctaLabel: string;
  onAction: () => void;
  title?: string;
  className?: string;
}

/**
 * Concise Vault empty state with a single gold call-to-action.
 */
export function EmptyState({
  message,
  ctaLabel,
  onAction,
  title,
  className,
}: EmptyStateProps) {
  const prefersReducedMotion = useReducedMotion();
  const [isPressed, setIsPressed] = useState(false);

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? VAULT_REDUCED_TRANSITION
          : { duration: VAULT_CARD_DURATION, ease: VAULT_EASE_OUT_SOFT }
      }
      className={cn(
        "raised flex flex-col items-center justify-center rounded-[var(--radius-card)] p-6 text-center",
        className,
      )}
    >
      {title ? (
        <h2 className="text-[20px] leading-[28px] font-medium text-ink">
          {title}
        </h2>
      ) : null}
      <p
        className={cn(
          "max-w-xs text-[15px] leading-[22px] text-ink-2",
          title && "mt-2",
        )}
      >
        {message}
      </p>
      <motion.button
        type="button"
        onClick={onAction}
        onPointerDown={() => setIsPressed(true)}
        onPointerUp={() => setIsPressed(false)}
        onPointerCancel={() => setIsPressed(false)}
        onPointerLeave={() => setIsPressed(false)}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
        transition={
          prefersReducedMotion ? VAULT_REDUCED_TRANSITION : VAULT_PRESS_SPRING
        }
        className={cn(
          "mt-5 h-11 rounded-[var(--radius-btn)] bg-gold px-5 text-[15px] font-medium text-primary-foreground transition-shadow",
          isPressed && "pressed",
        )}
      >
        {ctaLabel}
      </motion.button>
    </motion.div>
  );
}
