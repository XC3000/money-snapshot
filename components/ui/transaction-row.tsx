"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";
import {
  VAULT_CARD_DURATION,
  VAULT_CARD_STAGGER,
  VAULT_EASE_OUT_SOFT,
  VAULT_PRESS_SPRING,
  VAULT_REDUCED_TRANSITION,
} from "@/lib/motion";
import { MoneyAmount } from "@/components/ui/money-amount";

export type TransactionType = "income" | "expense";

interface TransactionRowProps {
  name: string;
  date: string;
  amount: number;
  type: TransactionType;
  icon: LucideIcon;
  index?: number;
  isNew?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * Tactile Vault transaction row with category icon in a `surface-3` circle,
 * name, date in `ink-3`, and right-aligned tabular-nums INR amount.
 */
export function TransactionRow({
  name,
  date,
  amount,
  type,
  icon: Icon,
  index = 0,
  isNew = false,
  onClick,
  className,
}: TransactionRowProps) {
  const prefersReducedMotion = useReducedMotion();
  const [isPressed, setIsPressed] = useState(false);

  const initialVariant = prefersReducedMotion
    ? { opacity: 0 }
    : isNew
      ? { opacity: 0, y: -16 }
      : { opacity: 0, y: 12 };

  const animateVariant = prefersReducedMotion
    ? { opacity: 1 }
    : { opacity: 1, y: 0 };

  const enterDelay = isNew ? 0 : index * VAULT_CARD_STAGGER;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      onPointerDown={() => setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onPointerLeave={() => setIsPressed(false)}
      initial={initialVariant}
      animate={animateVariant}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
      transition={
        prefersReducedMotion
          ? VAULT_REDUCED_TRANSITION
          : {
              opacity: {
                duration: VAULT_CARD_DURATION,
                delay: enterDelay,
                ease: VAULT_EASE_OUT_SOFT,
              },
              y: {
                duration: VAULT_CARD_DURATION,
                delay: enterDelay,
                ease: VAULT_EASE_OUT_SOFT,
              },
              scale: VAULT_PRESS_SPRING,
            }
      }
      className={cn(
        "raised flex w-full items-center justify-between gap-4 rounded-[var(--radius-card)] p-4 text-left transition-shadow",
        isPressed && "pressed",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-3 text-ink-2">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] leading-[22px] font-medium text-ink">
            {name}
          </p>
          <p className="truncate text-xs leading-4 text-ink-3">{date}</p>
        </div>
      </div>

      <MoneyAmount
        amount={type === "expense" ? -Math.abs(amount) : Math.abs(amount)}
        tone={type === "income" ? "in" : "out"}
        showPlusSign={type === "income"}
        highlightGold={isNew}
        className="shrink-0 text-[15px] leading-[22px] font-medium"
      />
    </motion.button>
  );
}
