"use client";

import { useEffect, useState } from "react";
import { animate, motion, useReducedMotion } from "motion/react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "cn";
import { formatINRParts } from "@/lib/format";
import {
  VAULT_CARD_DURATION,
  VAULT_COUNTUP_DURATION_MS,
  VAULT_EASE_OUT_SOFT,
  VAULT_PRESS_SPRING,
  VAULT_REDUCED_TRANSITION,
} from "@/lib/motion";
import { MoneyAmount } from "@/components/ui/money-amount";
import { Skeleton } from "@/components/ui/skeleton";

interface NetWorthCardProps {
  amount: number;
  monthlyDelta: number;
  label?: string;
  deltaLabel?: string;
  isLoading?: boolean;
  onPress?: () => void;
  className?: string;
}

/**
 * Tactile Vault hero card displaying total net worth (counted up over 900ms)
 * and the monthly delta with semantic in/out indicator.
 */
export function NetWorthCard({
  amount,
  monthlyDelta,
  label = "Net Worth",
  deltaLabel = "since last month",
  isLoading = false,
  onPress,
  className,
}: NetWorthCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [displayAmount, setDisplayAmount] = useState(
    prefersReducedMotion ? amount : 0,
  );
  const [isPressed, setIsPressed] = useState(false);

  useEffect(() => {
    if (isLoading) return;
    if (prefersReducedMotion) {
      setDisplayAmount(amount);
      return;
    }

    const controls = animate(0, amount, {
      duration: VAULT_COUNTUP_DURATION_MS / 1000,
      ease: VAULT_EASE_OUT_SOFT,
      onUpdate: (latest) => setDisplayAmount(latest),
    });

    return () => controls.stop();
  }, [amount, isLoading, prefersReducedMotion]);

  if (isLoading) {
    return (
      <section
        aria-busy="true"
        aria-label={label}
        className={cn(
          "raised rounded-[var(--radius-card)] p-6",
          className,
        )}
      >
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-4 h-14 w-56" />
        <Skeleton className="mt-4 h-5 w-44" />
      </section>
    );
  }

  const { sign, currency, whole, paise } = formatINRParts(displayAmount);
  const isPositive = monthlyDelta >= 0;
  const DeltaIcon = isPositive ? ArrowUpRight : ArrowDownRight;

  const CardTag = onPress ? motion.button : motion.section;

  return (
    <CardTag
      type={onPress ? "button" : undefined}
      onClick={onPress}
      onPointerDown={onPress ? () => setIsPressed(true) : undefined}
      onPointerUp={onPress ? () => setIsPressed(false) : undefined}
      onPointerCancel={onPress ? () => setIsPressed(false) : undefined}
      onPointerLeave={onPress ? () => setIsPressed(false) : undefined}
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      whileTap={onPress && !prefersReducedMotion ? { scale: 0.97 } : undefined}
      transition={
        prefersReducedMotion
          ? VAULT_REDUCED_TRANSITION
          : {
              opacity: { duration: VAULT_CARD_DURATION, ease: VAULT_EASE_OUT_SOFT },
              y: { duration: VAULT_CARD_DURATION, ease: VAULT_EASE_OUT_SOFT },
              scale: VAULT_PRESS_SPRING,
            }
      }
      className={cn(
        "raised w-full rounded-[var(--radius-card)] p-6 text-left",
        isPressed && "pressed",
        onPress && "cursor-pointer",
        className,
      )}
    >
      <p className="vault-label">{label}</p>

      <div className="mt-3 font-display text-[56px] leading-[60px] tracking-tight text-ink tabular-nums">
        {sign ? <span>{sign}</span> : null}
        <span>{currency}</span>
        <span>{whole}</span>
        <span className="text-[28px] leading-[36px] text-ink-2">
          {paise}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-1.5 text-[15px] leading-[22px]">
        <DeltaIcon
          className={cn("size-4 shrink-0", isPositive ? "text-in" : "text-out")}
          aria-hidden="true"
        />
        <MoneyAmount
          amount={monthlyDelta}
          tone={isPositive ? "in" : "out"}
          showPlusSign={isPositive}
          className="text-[14px] font-medium"
        />
        <span className="text-ink-2">{deltaLabel}</span>
      </div>
    </CardTag>
  );
}
