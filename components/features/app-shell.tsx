"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { MotionConfig } from "motion/react";
import {
  ArrowLeftRight,
  CalendarDays,
  ChevronsUpDown,
  ClipboardPaste,
  History,
  Inbox,
  LayoutGrid,
  Loader2,
  LogOut,
  Percent,
  PiggyBank,
  Plus,
  Search,
  UserRound,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { OfflineBanner } from "@/components/ui/offline-banner";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  QuickAddProvider,
  useQuickAdd,
} from "@/components/features/transactions/quick-add-provider";
import { BudgetSplitProvider } from "@/components/features/budget-split/budget-split-provider";
import { GlobalChangeCategoryDialog } from "@/components/features/transactions/change-category-dialog";
import { GlobalDeleteTransactionDialog } from "@/components/features/transactions/delete-transaction-dialog";
import { QuickExpenseModal } from "@/components/features/transactions/quick-expense/quick-expense-modal";
import { GlobalTransactionSheet } from "@/components/features/transactions/transaction-sheet";
import { CommandPalette } from "@/components/features/command-palette/command-palette";
import { BackgroundRefresh } from "@/components/features/navigation/background-refresh";
import { NavPendingIndicator } from "@/components/features/navigation/nav-pending-indicator";
import { createClient } from "@/lib/supabase/client";
import type {
  AccountRecord,
  CategoryRecord,
  PersonRecord,
} from "@/lib/types/finance";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutGrid },
  { href: "/month", label: "Month view", short: "Month", icon: CalendarDays },
  {
    href: "/transactions",
    label: "Transactions",
    short: "Activity",
    icon: ArrowLeftRight,
  },
  { href: "/budgets", label: "Budgets", short: "Budgets", icon: PiggyBank },
  { href: "/accounts", label: "Accounts", short: "Accounts", icon: Wallet },
  { href: "/people", label: "People", short: "People", icon: Users },
  { href: "/shared", label: "Shared with me", short: "Shared", icon: Inbox },
  {
    href: "/split",
    label: "50/30/20 Split",
    short: "50/30/20",
    icon: Percent,
  },
  { href: "/import", label: "Message import", short: "Import", icon: ClipboardPaste },
  { href: "/activity", label: "Audit log", short: "Audit", icon: History },
  { href: "/profile", label: "Profile", short: "Profile", icon: UserRound },
];

function isActive(pathname: string, href: string) {
  return href === "/dashboard"
    ? pathname === "/dashboard" || pathname === "/"
    : pathname.startsWith(href);
}

function Logo() {
  return (
    <Link
      href="/dashboard"
      className="flex items-center gap-2 rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span
        className="flex size-8 items-center justify-center rounded-lg bg-primary font-heading text-lg font-bold text-primary-foreground"
        aria-hidden="true"
      >
        ₹
      </span>
      <span className="font-heading text-lg font-semibold tracking-tight">
        Paisa
      </span>
    </Link>
  );
}

interface AppNavigationShellProps {
  children: React.ReactNode;
  userEmail?: string | null;
  displayName?: string | null;
  initialAccounts?: AccountRecord[];
  initialCategories?: CategoryRecord[];
  initialPeople?: PersonRecord[];
}

export function AppNavigationShell({
  children,
  userEmail,
  displayName,
  initialAccounts = [],
  initialCategories = [],
  initialPeople = [],
}: AppNavigationShellProps) {
  return (
    <MotionConfig reducedMotion="user">
      <QuickAddProvider
        initialAccounts={initialAccounts}
        initialCategories={initialCategories}
        initialPeople={initialPeople}
      >
        <BudgetSplitProvider>
          <ShellInner userEmail={userEmail} displayName={displayName}>
            {children}
          </ShellInner>
          <GlobalTransactionSheet />
          <QuickExpenseModal />
          <GlobalDeleteTransactionDialog />
          <GlobalChangeCategoryDialog />
          <BackgroundRefresh />
        </BudgetSplitProvider>
      </QuickAddProvider>
    </MotionConfig>
  );
}

const subscribeNoop = () => () => {};
const getIsAppleClient = () =>
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
const getIsAppleServer = () => true;

function ShellInner({
  children,
  userEmail,
  displayName,
}: {
  children: React.ReactNode;
  userEmail?: string | null;
  displayName?: string | null;
}) {
  const pathname = usePathname();
  const { openNew, openQuickExpense } = useQuickAdd();
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const isApple = useSyncExternalStore(
    subscribeNoop,
    getIsAppleClient,
    getIsAppleServer,
  );
  const shortcutLabel = isApple ? "⌘K" : "Ctrl+K";
  const displayLabel = displayName || userEmail?.split("@")[0] || "Account";
  const initials = displayLabel
    .split(/[\s._-]+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setIsCommandOpen((prev) => !prev);
        return;
      }
      if (isCommandOpen) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key !== "n" && key !== "q") {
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
      if (key === "q") {
        openQuickExpense();
      } else {
        openNew();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openNew, openQuickExpense, isCommandOpen]);

  return (
    <div className="flex min-h-dvh w-full overflow-x-clip">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      {/* Desktop Sidebar (>=1024px) */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar px-4 py-5 text-sidebar-foreground lg:flex">
        <div className="flex items-center justify-between px-2">
          <Logo />
          <ThemeToggle />
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => openNew()}
            className="press flex items-center justify-between rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-sm hover:brightness-105 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="flex items-center gap-2">
              <Plus className="size-4" aria-hidden="true" />
              Add transaction
            </span>
            <kbd className="rounded-md bg-primary-foreground/15 px-1.5 py-0.5 font-sans text-xs">
              N
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => openQuickExpense()}
            className="press flex items-center justify-between rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground shadow-2xs hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="flex items-center gap-2">
              <Zap className="size-4 text-expense" aria-hidden="true" />
              Quick expense
            </span>
            <kbd className="rounded-md bg-muted px-1.5 py-0.5 font-sans text-xs text-muted-foreground">
              Q
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setIsCommandOpen(true)}
            className="press flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-3.5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="flex items-center gap-2">
              <Search className="size-3.5" aria-hidden="true" />
              Search or jump…
            </span>
            <kbd className="rounded-md bg-muted px-1.5 py-0.5 font-sans text-[11px] text-muted-foreground">
              {shortcutLabel}
            </kbd>
          </button>
        </div>

        <nav aria-label="Main" className="flex flex-col gap-1">
          {nav.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "press flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  active && "bg-sidebar-accent text-sidebar-accent-foreground",
                )}
              >
                <item.icon
                  className={cn("size-4", active && "text-primary")}
                  aria-hidden="true"
                />
                {item.label}
                <NavPendingIndicator variant="sidebar" />
              </Link>
            );
          })}
        </nav>

        <UserMenuPopover
          variant="sidebar"
          initials={initials}
          displayLabel={displayLabel}
          userEmail={userEmail}
          onOpenCommand={() => setIsCommandOpen(true)}
        />
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/85 px-4 py-3 backdrop-blur lg:hidden">
          <Logo />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCommandOpen(true)}
              aria-label="Quick command and search"
              className="press inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <Search className="size-4" aria-hidden="true" />
            </button>
            <ThemeToggle />
            <UserMenuPopover
              variant="avatar"
              initials={initials}
              displayLabel={displayLabel}
              userEmail={userEmail}
              onOpenCommand={() => setIsCommandOpen(true)}
            />
          </div>
        </header>

        <OfflineBanner />

        <main
          id="main"
          className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pt-6 pb-32 md:px-8 lg:pb-12"
        >
          {children}
        </main>
      </div>

      {/* Mobile Floating Quick Expense & Gold Add Buttons */}
      <button
        type="button"
        onClick={() => openQuickExpense()}
        aria-label="Quick add expense"
        title="Quick add expense"
        className="press fixed right-5 bottom-[10.25rem] z-40 flex size-12 items-center justify-center rounded-2xl border border-border bg-card text-expense inset-shadow-edge shadow-lg dark:shadow-black/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:hidden"
      >
        <Zap className="size-5" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => openNew()}
        aria-label="Add transaction"
        className="press fixed right-5 bottom-24 z-40 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:hidden"
      >
        <Plus className="size-6" aria-hidden="true" />
      </button>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="mx-auto flex max-w-lg items-stretch justify-between px-2">
          {nav.slice(0, 5).map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  prefetch={true}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "press relative flex flex-col items-center gap-1 py-2.5 text-xs font-medium text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    active && "text-primary",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                      active && "bg-secondary",
                    )}
                  >
                    <item.icon className="size-5" aria-hidden="true" />
                  </span>
                  {item.short}
                  <NavPendingIndicator variant="tab" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <CommandPalette open={isCommandOpen} onOpenChange={setIsCommandOpen} />
    </div>
  );
}

function UserMenuPopover({
  variant,
  initials,
  displayLabel,
  userEmail,
  onOpenCommand,
}: {
  variant: "sidebar" | "avatar";
  initials: string;
  displayLabel: string;
  userEmail?: string | null;
  onOpenCommand: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        toast.error(error.message);
        return;
      }
      setOpen(false);
      toast.success("Signed out");
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Account menu"
        className={
          variant === "sidebar"
            ? "press mt-auto flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            : "press flex size-9 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        }
      >
        {variant === "sidebar" ? (
          <>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">
              {initials}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">
                {displayLabel}
              </span>
              {userEmail ? (
                <span className="truncate text-xs text-muted-foreground">
                  {userEmail}
                </span>
              ) : null}
            </span>
            <ChevronsUpDown
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </>
        ) : (
          initials
        )}
      </PopoverTrigger>

      <PopoverContent
        side={variant === "sidebar" ? "top" : "bottom"}
        align={variant === "sidebar" ? "start" : "end"}
        sideOffset={8}
        className="w-60 gap-1 rounded-2xl p-1.5"
      >
        <div className="flex flex-col px-2.5 py-2">
          <span className="truncate text-sm font-medium text-foreground">
            {displayLabel}
          </span>
          {userEmail ? (
            <span className="truncate text-xs text-muted-foreground">
              {userEmail}
            </span>
          ) : null}
        </div>

        <div className="h-px bg-border" />

        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onOpenCommand();
          }}
          className="press flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Search className="size-4 text-primary" aria-hidden="true" />
          Quick command
        </button>

        <Link
          href="/people"
          prefetch={true}
          onClick={() => setOpen(false)}
          className="press flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Users className="size-4 text-muted-foreground" aria-hidden="true" />
          People
        </Link>
        <Link
          href="/shared"
          prefetch={true}
          onClick={() => setOpen(false)}
          className="press flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Inbox className="size-4 text-muted-foreground" aria-hidden="true" />
          Shared with me
        </Link>
        <Link
          href="/split"
          prefetch={true}
          onClick={() => setOpen(false)}
          className="press flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Percent className="size-4 text-primary" aria-hidden="true" />
          50/30/20 Split
        </Link>
        <Link
          href="/import"
          prefetch={true}
          onClick={() => setOpen(false)}
          className="press flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ClipboardPaste className="size-4 text-muted-foreground" aria-hidden="true" />
          SMS import
        </Link>
        <Link
          href="/activity"
          prefetch={true}
          onClick={() => setOpen(false)}
          className="press flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <History className="size-4 text-muted-foreground" aria-hidden="true" />
          Audit log
        </Link>

        <Link
          href="/profile"
          onClick={() => setOpen(false)}
          className="press flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <UserRound className="size-4 text-muted-foreground" aria-hidden="true" />
          Profile
        </Link>

        <button
          type="button"
          disabled={signingOut}
          onClick={handleSignOut}
          className="press flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm font-medium text-destructive hover:bg-destructive/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
        >
          {signingOut ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <LogOut className="size-4" aria-hidden="true" />
          )}
          Sign out
        </button>
      </PopoverContent>
    </Popover>
  );
}
