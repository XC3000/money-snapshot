"use client";

import { motion, useReducedMotion } from "motion/react";
import { cn } from "cn";
import { formatINRParts } from "@/lib/format";
import { VAULT_REDUCED_TRANSITION } from "@/lib/motion";

export type MoneyTone = "neutral" | "in" | "out";

interface MoneyAmountProps {
  amount: number;
  tone?: MoneyTone;
  showPlusSign?: boolean;
  highlightGold?: boolean;
  className?: string;
  paiseClassName?: string;
}

const TONE_CLASS: Record<MoneyTone, string> = {
  neutral: "text-ink",
  in: "text-in",
  out: "text-out",
};

/**
 * Tabular monospace INR currency display with smaller secondary-ink paise.
 */
export function MoneyAmount({
  amount,
  tone = "neutral",
  showPlusSign = false,
  highlightGold = false,
  className,
  paiseClassName,
}: MoneyAmountProps) {
  const prefersReducedMotion = useReducedMotion();
  const { sign, currency, whole, paise } = formatINRParts(amount, {
    showPlusSign,
  });

  return (
    <motion.span
      initial={
        highlightGold
          ? prefersReducedMotion
            ? { opacity: 0.5 }
            : { color: "var(--color-gold)" }
          : false
      }
      animate={
        highlightGold
          ? prefersReducedMotion
            ? { opacity: 1 }
            : {
                color:
                  tone === "in"
                    ? "var(--color-in)"
                    : tone === "out"
                      ? "var(--color-out)"
                      : "var(--color-ink)",
              }
          : undefined
      }
      transition={
        highlightGold
          ? prefersReducedMotion
            ? VAULT_REDUCED_TRANSITION
            : { duration: 0.3, ease: [0.22, 1, 0.36, 1] }
          : undefined
      }
      className={cn("num inline-flex items-baseline", TONE_CLASS[tone], className)}
    >
      {sign ? <span>{sign}</span> : null}
      <span>{currency}</span>
      <span>{whole}</span>
      <span
        className={cn(
          "text-[0.72em] text-ink-2 font-normal",
          paiseClassName,
        )}
      >
        {paise}
      </span>
    </motion.span>
  );
}
