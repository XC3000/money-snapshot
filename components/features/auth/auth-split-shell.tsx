"use client";

import Link from "next/link";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { VAULT_REDUCED_TRANSITION } from "@/lib/motion";

interface AuthSplitShellProps {
  children: React.ReactNode;
}

/**
 * Split desktop / single-column mobile auth container:
 * Left: Instrument Serif headline over a subtle animated gold gradient mesh.
 * Right: Raised Vault auth card with ThemeToggle.
 */
export function AuthSplitShell({ children }: AuthSplitShellProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-bg text-ink lg:grid lg:grid-cols-2">
        {/* Left panel (desktop >=1024px) */}
        <div className="relative hidden overflow-hidden border-r border-line bg-surface-1 p-12 lg:flex lg:flex-col lg:justify-between">
          <div
            aria-hidden="true"
            className="auth-gold-mesh pointer-events-none absolute -top-24 -left-24 size-[460px] rounded-full blur-3xl"
            style={{
              background:
                "radial-gradient(circle, var(--color-gold-soft) 0%, transparent 70%)",
            }}
          />
          <div
            aria-hidden="true"
            className="auth-gold-mesh pointer-events-none absolute -right-24 -bottom-24 size-[420px] rounded-full blur-3xl"
            style={{
              background:
                "radial-gradient(circle, var(--color-gold-soft) 0%, transparent 72%)",
              animationDelay: "-7s",
            }}
          />

          <div className="relative z-10 flex items-center justify-between">
            <Link
              href="/login"
              className="font-display text-2xl tracking-tight text-ink"
            >
              Money Snapshot
            </Link>
          </div>

          <div className="relative z-10 max-w-md space-y-4">
            <p className="vault-label">Personal Wealth Ledger</p>
            <h1 className="font-display text-[56px] leading-[60px] tracking-tight text-ink">
              Your money, at a glance.
            </h1>
            <p className="text-[15px] leading-[22px] text-ink-2">
              Calm, accurate tracking of every rupee across your accounts,
              budgets, and monthly cashflow.
            </p>
          </div>

          <p className="relative z-10 text-xs text-ink-2">
            Private by default. Row-level security on every record.
          </p>
        </div>

        {/* Right panel (form card) */}
        <div className="flex min-h-screen flex-col justify-between px-5 py-6 lg:px-12 lg:py-8">
          <div className="flex items-center justify-between">
            <Link
              href="/login"
              className="font-display text-2xl tracking-tight text-ink lg:hidden"
            >
              Money Snapshot
            </Link>
            <div className="ml-auto">
              <ThemeToggle variant="compact" />
            </div>
          </div>

          <motion.div
            initial={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }
            }
            animate={
              prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
            }
            transition={
              prefersReducedMotion
                ? VAULT_REDUCED_TRANSITION
                : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
            className="mx-auto my-8 w-full max-w-md"
          >
            {children}
          </motion.div>

          <p className="text-center text-xs text-ink-2 lg:text-left">
            Money Snapshot
          </p>
        </div>
      </div>
    </MotionConfig>
  );
}
