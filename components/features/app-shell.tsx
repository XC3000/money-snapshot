"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeftRight,
  Home,
  Landmark,
  PieChart,
  Plus,
  User,
} from "lucide-react";
import { cn } from "cn";
import { VAULT_PRESS_SPRING, VAULT_REDUCED_TRANSITION } from "@/lib/motion";
import { OfflineBanner } from "@/components/ui/offline-banner";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { toast } from "sonner";

interface NavDestination {
  id: string;
  label: string;
  href: string;
  icon: typeof Home;
}

const MOBILE_LEFT_NAV: NavDestination[] = [
  { id: "home", label: "Home", href: "/dashboard", icon: Home },
  {
    id: "transactions",
    label: "Transactions",
    href: "/transactions",
    icon: ArrowLeftRight,
  },
];

const MOBILE_RIGHT_NAV: NavDestination[] = [
  { id: "budgets", label: "Budgets", href: "/budgets", icon: PieChart },
  { id: "profile", label: "Profile", href: "/profile", icon: User },
];

const SIDEBAR_NAV: NavDestination[] = [
  { id: "home", label: "Home", href: "/dashboard", icon: Home },
  {
    id: "transactions",
    label: "Transactions",
    href: "/transactions",
    icon: ArrowLeftRight,
  },
  { id: "budgets", label: "Budgets", href: "/budgets", icon: PieChart },
  { id: "accounts", label: "Accounts", href: "/accounts", icon: Landmark },
  { id: "profile", label: "Profile", href: "/profile", icon: User },
];

interface AppNavigationShellProps {
  children: React.ReactNode;
  userEmail?: string | null;
  displayName?: string | null;
  onAddClick?: () => void;
}

function isRouteActive(pathname: string, href: string) {
  if (href === "/dashboard") {
    return pathname === "/dashboard" || pathname.startsWith("/month/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Responsive Money Snapshot shell:
 * - Mobile (<1024px): compact header + 5-item bottom tab bar with raised gold Add button
 * - Desktop (>=1024px): persistent left sidebar + top header with ThemeToggle
 */
export function AppNavigationShell({
  children,
  userEmail,
  displayName,
  onAddClick,
}: AppNavigationShellProps) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const [addPressed, setAddPressed] = useState(false);

  const handleAdd = () => {
    if (onAddClick) {
      onAddClick();
      return;
    }
    toast.info("Transaction entry opens in Phase 2.");
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== "n" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      if (onAddClick) {
        onAddClick();
      } else {
        toast.info("Transaction entry opens in Phase 2.");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onAddClick]);

  const renderMobileItem = (item: NavDestination) => {
    const Icon = item.icon;
    const active = isRouteActive(pathname, item.href);

    return (
      <Link
        key={item.id}
        href={item.href}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-w-14 flex-col items-center justify-center gap-1 rounded-[var(--radius-btn)] px-2 py-1.5 transition-colors",
          active ? "text-ink" : "text-ink-2 hover:text-ink",
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
        <span className="text-[11px] leading-4 font-medium tracking-[0.03em]">
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-bg text-ink">
        <OfflineBanner />

        <div className="flex min-h-screen">
          {/* Desktop Sidebar (>=1024px) */}
          <aside
            aria-label="Sidebar navigation"
            className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-line lg:bg-surface-1 lg:p-6"
          >
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between">
                <Link
                  href="/dashboard"
                  className="font-display text-2xl tracking-tight text-ink"
                >
                  Money Snapshot
                </Link>
              </div>

              <motion.button
                type="button"
                onClick={handleAdd}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                transition={
                  prefersReducedMotion
                    ? VAULT_REDUCED_TRANSITION
                    : VAULT_PRESS_SPRING
                }
                aria-label="Add transaction (shortcut N)"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-gold px-4 text-sm font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>Add transaction</span>
              </motion.button>

              <nav aria-label="Main navigation" className="flex flex-col gap-1.5">
                {SIDEBAR_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(pathname, item.href);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-[var(--radius-btn)] px-3.5 py-2.5 text-sm font-medium transition-colors",
                        active
                          ? "raised text-ink"
                          : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex flex-col gap-3 border-t border-line pt-4">
              {displayName || userEmail ? (
                <div className="min-w-0">
                  {displayName ? (
                    <p className="truncate text-sm font-medium text-ink">
                      {displayName}
                    </p>
                  ) : null}
                  {userEmail ? (
                    <p className="truncate text-xs text-ink-2">{userEmail}</p>
                  ) : null}
                </div>
              ) : null}
              <ThemeToggle variant="segmented" />
            </div>
          </aside>

          {/* Main Column */}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md">
              <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-5 lg:px-8">
                <Link
                  href="/dashboard"
                  className="font-display text-2xl tracking-tight text-ink lg:hidden"
                >
                  Money Snapshot
                </Link>
                <span className="hidden text-xs font-medium uppercase tracking-[0.08em] text-ink-2 lg:inline">
                  Vault Workspace
                </span>
                <ThemeToggle variant="compact" />
              </div>
            </header>

            <motion.main
              key={pathname}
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
              className="mx-auto w-full max-w-5xl flex-1 px-5 py-6 pb-28 lg:px-8 lg:pb-10"
            >
              {children}
            </motion.main>
          </div>
        </div>

        {/* Mobile Bottom Tab Bar (<1024px) */}
        <nav
          aria-label="Mobile bottom navigation"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface-1/95 backdrop-blur-md lg:hidden"
        >
          <div className="mx-auto flex h-20 w-full max-w-md items-center justify-between px-5 pb-[env(safe-area-inset-bottom)]">
            {MOBILE_LEFT_NAV.map(renderMobileItem)}

            <motion.button
              type="button"
              onClick={handleAdd}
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
                  : "shadow-[0_8px_20px_rgba(23,22,26,0.28)] dark:shadow-[0_8px_20px_rgba(5,5,6,0.75)]",
              )}
            >
              <Plus className="size-6 stroke-[2.25]" aria-hidden="true" />
            </motion.button>

            {MOBILE_RIGHT_NAV.map(renderMobileItem)}
          </div>
        </nav>
      </div>
    </MotionConfig>
  );
}
