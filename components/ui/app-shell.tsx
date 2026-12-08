"use client";

import Link from "next/link";
import { useState } from "react";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeftRight,
  Home,
  PieChart,
  Plus,
  User,
} from "lucide-react";
import { cn } from "cn";
import { VAULT_PRESS_SPRING, VAULT_REDUCED_TRANSITION } from "@/lib/motion";

export type AppTabId =
  | "home"
  | "transactions"
  | "budgets"
  | "profile";

interface NavItem {
  id: AppTabId;
  label: string;
  href?: string;
  icon: typeof Home;
}

const LEFT_TABS: NavItem[] = [
  { id: "home", label: "Home", href: "/", icon: Home },
  {
    id: "transactions",
    label: "Transactions",
    href: "/transactions",
    icon: ArrowLeftRight,
  },
];

const RIGHT_TABS: NavItem[] = [
  { id: "budgets", label: "Budgets", href: "/budgets", icon: PieChart },
  { id: "profile", label: "Profile", href: "/profile", icon: User },
];

interface AppShellProps {
  children: React.ReactNode;
  activeTab?: AppTabId;
  onTabChange?: (tab: AppTabId) => void;
  onAddClick?: () => void;
  className?: string;
}

/**
 * Mobile-first Vault application shell with a 5-slot bottom tab bar
 * featuring a raised champagne-gold "Add" button in the center.
 */
export function AppShell({
  children,
  activeTab = "home",
  onTabChange,
  onAddClick,
  className,
}: AppShellProps) {
  const prefersReducedMotion = useReducedMotion();
  const [addPressed, setAddPressed] = useState(false);

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    const content = (
      <span className="flex flex-col items-center gap-1">
        <Icon className="size-5" aria-hidden="true" />
        <span className="text-[11px] leading-4 tracking-[0.04em]">
          {item.label}
        </span>
      </span>
    );

    const classes = cn(
      "flex min-w-14 flex-col items-center justify-center rounded-[var(--radius-btn)] px-2 py-1.5 transition-colors",
      isActive ? "text-ink" : "text-ink-2 hover:text-ink",
    );

    if (onTabChange || !item.href) {
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => onTabChange?.(item.id)}
          aria-label={item.label}
          aria-current={isActive ? "page" : undefined}
          className={classes}
        >
          {content}
        </button>
      );
    }

    return (
      <Link
        key={item.id}
        href={item.href}
        aria-label={item.label}
        aria-current={isActive ? "page" : undefined}
        className={classes}
      >
        {content}
      </Link>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-bg text-ink">
        <div
          className={cn(
            "mx-auto flex min-h-screen w-full max-w-md flex-col px-5 pt-6 pb-28",
            className,
          )}
        >
          {children}
        </div>

        <nav
          aria-label="Primary navigation"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface-1/95 backdrop-blur-md"
        >
          <div className="mx-auto flex h-20 w-full max-w-md items-center justify-between px-5 pb-[env(safe-area-inset-bottom)]">
            {LEFT_TABS.map(renderNavItem)}

            <motion.button
              type="button"
              onClick={onAddClick}
              onPointerDown={() => setAddPressed(true)}
              onPointerUp={() => setAddPressed(false)}
              onPointerCancel={() => setAddPressed(false)}
              onPointerLeave={() => setAddPressed(false)}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
              transition={
                prefersReducedMotion
                  ? VAULT_REDUCED_TRANSITION
                  : VAULT_PRESS_SPRING
              }
              aria-label="Add transaction"
              className={cn(
                "-mt-5 flex size-14 items-center justify-center rounded-full border border-line bg-gold text-primary-foreground transition-shadow",
                addPressed
                  ? "pressed"
                  : "shadow-[0_8px_20px_rgba(5,5,6,0.35)]",
              )}
            >
              <Plus className="size-6 stroke-[2.25]" aria-hidden="true" />
            </motion.button>

            {RIGHT_TABS.map(renderNavItem)}
          </div>
        </nav>
      </div>
    </MotionConfig>
  );
}
