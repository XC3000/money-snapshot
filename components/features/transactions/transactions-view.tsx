"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  History,
  Loader2,
  Plus,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import type { MonthContext } from "@/lib/analytics/month";
import { formatINR } from "@/lib/format/currency";
import { getSpendAmount } from "@/lib/analytics/spend";
import type { TransactionKind, TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { NativeSelect, Segmented } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import {
  DailyLedgerCards,
  groupTransactionsByDay,
} from "./daily-ledger-cards";
import {
  applyOptimisticTransactionEvent,
  useQuickAdd,
} from "./quick-add-provider";

type KindFilter = "all" | TransactionKind;

export function TransactionsView({
  initialTransactions,
  totalCount,
  currentPage,
  pageSize,
  monthContext,
  isAllTime,
  todayIso,
  sharedSlot,
}: {
  initialTransactions: TransactionRecord[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  monthContext: MonthContext;
  isAllTime: boolean;
  todayIso: string;
  /** Read-only expenses others tagged this user on (rendered server-side). */
  sharedSlot?: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, startTransition] = useTransition();
  const [pendingDirection, setPendingDirection] = useState<
    "prev" | "next" | "scope" | null
  >(null);

  const { accounts, categories, people, openNew, subscribeTransactionEvents } =
    useQuickAdd();

  const [items, setItems] = useState<TransactionRecord[]>(initialTransactions);
  const [recentCommitId, setRecentCommitId] = useState<string | null>(null);

  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [kind, setKind] = useState<KindFilter>(
    (searchParams.get("type") as KindFilter) || "all",
  );
  const [accountId, setAccountId] = useState(
    searchParams.get("account") ?? "all",
  );
  const [categoryId, setCategoryId] = useState(
    searchParams.get("category") ?? "all",
  );
  const [personId, setPersonId] = useState(
    searchParams.get("person") ?? "all",
  );
  const [from, setFrom] = useState(searchParams.get("from") ?? "");
  const [to, setTo] = useState(searchParams.get("to") ?? "");
  const [showFilters, setShowFilters] = useState(
    Boolean(
      searchParams.get("account") ||
        searchParams.get("category") ||
        searchParams.get("person") ||
        searchParams.get("from") ||
        searchParams.get("to"),
    ),
  );
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    setItems(initialTransactions);
  }, [initialTransactions]);

  useEffect(() => {
    if (isAllTime) return;
    router.prefetch(`/transactions?month=${monthContext.prevMonthKey}`, {
      kind: "full",
    });
    router.prefetch(`/transactions?month=${monthContext.nextMonthKey}`, {
      kind: "full",
    });
  }, [
    router,
    isAllTime,
    monthContext.prevMonthKey,
    monthContext.nextMonthKey,
  ]);

  useEffect(() => {
    function fitsScope(tx: TransactionRecord) {
      if (isAllTime) return true;
      return (
        tx.occurred_on >= monthContext.monthStartISO &&
        tx.occurred_on <= monthContext.monthEndISO
      );
    }

    return subscribeTransactionEvents((event) => {
      if (event.type === "commit") {
        setRecentCommitId(event.transaction.id);
      }
      setItems((prev) =>
        applyOptimisticTransactionEvent(prev, event, { fitsScope }),
      );
    });
  }, [
    subscribeTransactionEvents,
    isAllTime,
    monthContext.monthStartISO,
    monthContext.monthEndISO,
  ]);

  function buildUrlParams(overrides?: {
    month?: string | null;
    scope?: "all" | null;
    page?: number | null;
    from?: string;
    to?: string;
  }) {
    const params = new URLSearchParams();
    const nextScope =
      overrides && "scope" in overrides
        ? overrides.scope
        : isAllTime
          ? "all"
          : null;
    const nextMonth =
      overrides && "month" in overrides
        ? overrides.month
        : searchParams.get("month");
    const nextFrom =
      overrides && "from" in overrides ? (overrides.from ?? "") : from;
    const nextTo = overrides && "to" in overrides ? (overrides.to ?? "") : to;

    if (nextScope === "all") params.set("scope", "all");
    else if (nextMonth) params.set("month", nextMonth);

    if (deferredQuery.trim()) params.set("q", deferredQuery.trim());
    if (kind !== "all") params.set("type", kind);
    if (accountId !== "all") params.set("account", accountId);
    if (categoryId !== "all") params.set("category", categoryId);
    if (personId !== "all") params.set("person", personId);
    if (nextFrom) params.set("from", nextFrom);
    if (nextTo) params.set("to", nextTo);

    const nextPage =
      overrides && "page" in overrides ? overrides.page : currentPage;
    if (nextScope === "all" && nextPage && nextPage > 1) {
      params.set("page", String(nextPage));
    }
    return params.toString();
  }

  // Sync search & filter query params cleanly
  useEffect(() => {
    const nextQs = buildUrlParams();
    const currentQs = searchParams.toString();
    if (nextQs !== currentQs) {
      router.replace(nextQs ? `${pathname}?${nextQs}` : pathname, {
        scroll: false,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    deferredQuery,
    kind,
    accountId,
    categoryId,
    personId,
    from,
    to,
    currentPage,
  ]);

  function navigateToMonth(targetKey: string, dir: "prev" | "next") {
    if (isNavigating) return;
    setPendingDirection(dir);
    const qs = buildUrlParams({
      scope: null,
      month: targetKey,
      from: "",
      to: "",
      page: 1,
    });
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  }

  function toggleAllTime(enableAll: boolean) {
    if (isNavigating) return;
    setPendingDirection("scope");
    if (!enableAll) {
      setFrom("");
      setTo("");
    }
    const qs = buildUrlParams({
      scope: enableAll ? "all" : null,
      month: enableAll ? null : monthContext.monthKey,
      from: enableAll ? from : "",
      to: enableAll ? to : "",
      page: 1,
    });
    startTransition(() => {
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  }

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return items.filter((t) => {
      if (kind !== "all" && t.kind !== kind) return false;
      if (
        accountId !== "all" &&
        t.account_id !== accountId &&
        t.transfer_account_id !== accountId
      ) {
        return false;
      }
      if (categoryId !== "all" && t.category_id !== categoryId) return false;
      if (
        personId !== "all" &&
        !(t.shares ?? []).some((s) => s.person_id === personId)
      ) {
        return false;
      }
      if (from && t.occurred_on < from) return false;
      if (to && t.occurred_on > to) return false;
      if (q) {
        const cat = categories.find((c) => c.id === t.category_id)?.name ?? "";
        const acc = accounts.find((a) => a.id === t.account_id)?.name ?? "";
        const names = (t.shares ?? [])
          .map((s) => people.find((p) => p.id === s.person_id)?.name ?? "")
          .join(" ");
        if (
          !`${t.title ?? ""} ${t.description ?? ""} ${cat} ${acc} ${names} ${t.amount}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    items,
    categories,
    accounts,
    people,
    deferredQuery,
    kind,
    accountId,
    categoryId,
    personId,
    from,
    to,
  ]);

  const groups = useMemo(() => groupTransactionsByDay(filtered), [filtered]);

  const activeFilters = [
    kind !== "all",
    accountId !== "all",
    categoryId !== "all",
    personId !== "all",
    Boolean(from),
    Boolean(to),
  ].filter(Boolean).length;

  const clearAll = () => {
    setQuery("");
    setKind("all");
    setAccountId("all");
    setCategoryId("all");
    setPersonId("all");
    setFrom("");
    setTo("");
  };

  const totalIn = filtered
    .filter((t) => t.kind === "income")
    .reduce((s, t) => s + t.amount, 0);
  const totalOut = filtered
    .filter((t) => t.kind === "expense")
    .reduce((s, t) => s + getSpendAmount(t), 0);
  const netTotal = totalIn - totalOut;

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const activeDirection = isNavigating ? pendingDirection : null;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={`${filtered.length} ${filtered.length === 1 ? "entry" : "entries"}`}
        title="Transactions"
        action={
          <div className="flex items-center gap-2">
            <Link
              href="/import"
              prefetch={true}
              className="press inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted sm:text-sm"
            >
              <ClipboardPaste
                className="size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="hidden sm:inline">SMS import</span>
              <span className="sm:hidden">Import</span>
            </Link>
            <Link
              href={`/month?month=${monthContext.monthKey}`}
              prefetch={true}
              className="press inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted sm:text-sm"
            >
              <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
              Calendar
            </Link>
            <button
              type="button"
              onClick={() => openNew()}
              className="press hidden h-9 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:inline-flex"
            >
              <Plus className="size-4" aria-hidden="true" />
              Add
              <kbd className="rounded bg-primary-foreground/15 px-1.5 text-xs">
                N
              </kbd>
            </button>
          </div>
        }
      />

      {/* Month Stepper + Scope Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!isAllTime ? (
          <div className="flex items-center gap-1 rounded-full border border-border bg-card p-1">
            <button
              type="button"
              disabled={isNavigating}
              aria-label={`Previous month (${monthContext.prevMonthShort})`}
              onClick={() =>
                navigateToMonth(monthContext.prevMonthKey, "prev")
              }
              className="press flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              {activeDirection === "prev" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <ChevronLeft className="size-4" aria-hidden="true" />
              )}
            </button>
            <span className="min-w-28 px-2 text-center font-heading text-sm font-semibold tabular-nums">
              {monthContext.monthShort} {monthContext.year}
            </span>
            <button
              type="button"
              disabled={isNavigating}
              aria-label="Next month"
              onClick={() =>
                navigateToMonth(monthContext.nextMonthKey, "next")
              }
              className="press flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              {activeDirection === "next" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <ChevronRight className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        ) : (
          <div className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm font-semibold">
            <History className="size-4 text-primary" aria-hidden="true" />
            All months
          </div>
        )}

        <div className="flex items-center gap-2">
          {!isAllTime && !monthContext.isCurrentMonth ? (
            <button
              type="button"
              disabled={isNavigating}
              onClick={() =>
                navigateToMonth(todayIso.slice(0, 7), "prev")
              }
              className="press h-9 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted"
            >
              This month
            </button>
          ) : null}
          <button
            type="button"
            disabled={isNavigating}
            onClick={() => toggleAllTime(!isAllTime)}
            className={cn(
              "press inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
              isAllTime
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {activeDirection === "scope" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <History className="size-3.5" aria-hidden="true" />
            )}
            {isAllTime ? "Back to month" : "All time"}
          </button>
        </div>
      </div>

      {/* 3-Column Summary Strip (Income | Expense | Total) */}
      <div className="grid grid-cols-3 divide-x divide-border rounded-2xl border border-border bg-card py-3 text-center">
        <div className="flex flex-col gap-0.5 px-2">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Income
          </span>
          <span className="truncate font-heading text-sm font-semibold text-income tabular-nums sm:text-base">
            {formatINR(totalIn)}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 px-2">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Expense
          </span>
          <span className="truncate font-heading text-sm font-semibold text-expense tabular-nums sm:text-base">
            {formatINR(totalOut)}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 px-2">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Total
          </span>
          <span
            className={cn(
              "truncate font-heading text-sm font-semibold tabular-nums sm:text-base",
              netTotal > 0
                ? "text-income"
                : netTotal < 0
                  ? "text-foreground"
                  : "text-muted-foreground",
            )}
          >
            {netTotal < 0 ? "−" : ""}
            {formatINR(Math.abs(netTotal))}
          </span>
        </div>
      </div>

      {/* Compact Search & Filter Bar */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-2.5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search transactions"
              placeholder="Search titles, tags, accounts, amounts…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-9.5 pl-9"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            aria-expanded={showFilters}
            aria-controls="tx-filters"
            className={cn(
              "press relative inline-flex h-9.5 items-center gap-2 rounded-xl border border-border px-3 text-xs font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:text-sm",
              showFilters && "bg-muted",
            )}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilters > 0 ? (
              <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground">
                {activeFilters}
              </span>
            ) : null}
          </button>
        </div>

        <Segmented<KindFilter>
          label="Filter by type"
          value={kind}
          onChange={setKind}
          options={[
            { value: "all", label: "All" },
            { value: "expense", label: "Expense" },
            { value: "income", label: "Income" },
            { value: "transfer", label: "Transfer" },
          ]}
        />

        {showFilters ? (
          <div
            id="tx-filters"
            className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="f-account">Account</Label>
              <NativeSelect
                id="f-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                <option value="all">All accounts</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.archived ? " (archived)" : ""}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="f-category">Category</Label>
              <NativeSelect
                id="f-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="f-person">Person</Label>
              <NativeSelect
                id="f-person"
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
              >
                <option value="all">Anyone</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.archived ? " (archived)" : ""}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="f-from">From</Label>
              <DatePicker
                id="f-from"
                value={from}
                max={to || undefined}
                placeholder="Start date"
                allowClear
                ariaLabel="Filter start date"
                onChange={setFrom}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="f-to">To</Label>
              <DatePicker
                id="f-to"
                value={to}
                min={from || undefined}
                placeholder="End date"
                allowClear
                ariaLabel="Filter end date"
                onChange={setTo}
              />
            </div>
          </div>
        ) : null}

        {activeFilters > 0 || query ? (
          <div className="flex justify-end px-1 text-xs">
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <X className="size-3.5" aria-hidden="true" />
              Clear filters
            </button>
          </div>
        ) : null}
      </div>

      {sharedSlot}

      {/* Daily Ledger Cards */}
      {groups.length === 0 ? (
        items.length === 0 ? (
          <EmptyState
            icon={<Plus className="size-6" aria-hidden="true" />}
            title={
              isAllTime
                ? "No transactions yet"
                : `No entries in ${monthContext.monthShort} ${monthContext.year}`
            }
            message="Record an expense, income, or transfer. Click any entry icon anytime to switch its tag."
            ctaLabel="Add a transaction"
            onAction={() => openNew()}
          />
        ) : (
          <EmptyState
            icon={<SearchX className="size-6" aria-hidden="true" />}
            title="No matching transactions"
            message="Try adjusting your search or clearing the active filters."
            ctaLabel="Clear filters"
            onAction={clearAll}
          />
        )
      ) : (
        <div
          className={cn(
            "flex flex-col gap-3 transition-opacity",
            isNavigating && "opacity-60",
          )}
        >
          <DailyLedgerCards
            groups={groups}
            todayIso={todayIso}
            showMonthInHeader={isAllTime}
            recentCommitId={recentCommitId}
          />

          {isAllTime && totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2 text-sm text-muted-foreground">
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => {
                    const qs = buildUrlParams({ page: currentPage - 1 });
                    router.push(qs ? `${pathname}?${qs}` : pathname);
                  }}
                  className="press rounded-lg border border-border bg-card px-3 py-1.5 font-medium text-foreground disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => {
                    const qs = buildUrlParams({ page: currentPage + 1 });
                    router.push(qs ? `${pathname}?${qs}` : pathname);
                  }}
                  className="press rounded-lg border border-border bg-card px-3 py-1.5 font-medium text-foreground disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
