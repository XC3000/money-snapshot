"use client";

import Link from "next/link";
import { MotionConfig } from "motion/react";
import {
  ArrowLeftRight,
  Home,
  PieChart,
  Plus,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type AppTabId = "home" | "transactions" | "budgets" | "profile";

interface NavItem {
  id: AppTabId;
  label: string;
  href?: string;
  icon: typeof Home;
}

const LEFT_TABS: NavItem[] = [
  { id: "home", label: "Home", href: "/dashboard", icon: Home },
  {
    id: "transactions",
    label: "Activity",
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

export function AppShell({
  children,
  activeTab = "home",
  onTabChange,
  onAddClick,
  className,
}: AppShellProps) {
  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    const content = (
      <span className="flex flex-col items-center gap-1">
        <Icon className="size-5" aria-hidden="true" />
        <span className="text-xs font-medium">{item.label}</span>
      </span>
    );

    const classes = cn(
      "press flex min-w-14 flex-col items-center justify-center rounded-xl px-2 py-1.5 transition-colors",
      isActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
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
      <div className="min-h-screen bg-background text-foreground">
        <div
          className={cn(
            "mx-auto flex min-h-screen w-full max-w-md flex-col px-4 pt-6 pb-28",
            className,
          )}
        >
          {children}
        </div>

        <nav
          aria-label="Primary navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur"
        >
          <div className="mx-auto flex h-20 w-full max-w-md items-center justify-between px-5 pb-[env(safe-area-inset-bottom)]">
            {LEFT_TABS.map(renderNavItem)}

            <button
              type="button"
              onClick={onAddClick}
              aria-label="Add transaction"
              className="press -mt-5 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <Plus className="size-6" aria-hidden="true" />
            </button>

            {RIGHT_TABS.map(renderNavItem)}
          </div>
        </nav>
      </div>
    </MotionConfig>
  );
}
