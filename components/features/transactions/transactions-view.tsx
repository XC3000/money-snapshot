"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence } from "motion/react";
import {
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
} from "react";
import { formatINR } from "@/lib/format/currency";
import type { TransactionKind, TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import { DatePicker } from "@/components/ui/date-picker";
import { NativeSelect, Segmented } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { useQuickAdd } from "./quick-add-provider";
import { TransactionListRow } from "./transaction-list-row";

type KindFilter = "all" | TransactionKind;

function dayHeading(iso: string) {
  const today = new Date().toISOString().slice(0, 10);
  if (iso === today) return "Today";
  const y = new Date(`${today}T00:00:00`);
  y.setDate(y.getDate() - 1);
  const yIso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
  if (iso === yIso) return "Yesterday";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function TransactionsView({
  initialTransactions,
  totalCount,
  currentPage,
  pageSize,
}: {
  initialTransactions: TransactionRecord[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { accounts, categories, openNew, subscribeTransactionEvents } =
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
  const [from, setFrom] = useState(searchParams.get("from") ?? "");
  const [to, setTo] = useState(searchParams.get("to") ?? "");
  const [showFilters, setShowFilters] = useState(
    Boolean(
      searchParams.get("account") ||
        searchParams.get("category") ||
        searchParams.get("from") ||
        searchParams.get("to"),
    ),
  );
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    setItems(initialTransactions);
  }, [initialTransactions]);

  useEffect(() => {
    return subscribeTransactionEvents((event) => {
      if (event.type === "upsert_optimistic") {
        setItems((prev) => {
          const exists = prev.some((t) => t.id === event.transaction.id);
          if (exists) {
            return prev.map((t) =>
              t.id === event.transaction.id ? event.transaction : t,
            );
          }
          return [event.transaction, ...prev];
        });
      } else if (event.type === "commit") {
        setRecentCommitId(event.transaction.id);
        setItems((prev) => {
          const withoutTemp = prev.filter(
            (t) => t.id !== event.tempId && t.id !== event.transaction.id,
          );
          return [event.transaction, ...withoutTemp].sort((a, b) =>
            b.occurred_on.localeCompare(a.occurred_on),
          );
        });
      } else if (event.type === "rollback") {
        setItems((prev) => prev.filter((t) => t.id !== event.tempId));
      } else if (event.type === "delete") {
        setItems((prev) => prev.filter((t) => t.id !== event.transaction.id));
      } else if (event.type === "restore") {
        setItems((prev) =>
          [event.transaction, ...prev].sort((a, b) =>
            b.occurred_on.localeCompare(a.occurred_on),
          ),
        );
      }
    });
  }, [subscribeTransactionEvents]);

  // Sync URL query params cleanly
  useEffect(() => {
    const params = new URLSearchParams();
    if (deferredQuery.trim()) params.set("q", deferredQuery.trim());
    if (kind !== "all") params.set("type", kind);
    if (accountId !== "all") params.set("account", accountId);
    if (categoryId !== "all") params.set("category", categoryId);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (currentPage > 1) params.set("page", String(currentPage));

    const nextQs = params.toString();
    const currentQs = searchParams.toString();
    if (nextQs !== currentQs) {
      router.replace(nextQs ? `${pathname}?${nextQs}` : pathname, {
        scroll: false,
      });
    }
  }, [
    deferredQuery,
    kind,
    accountId,
    categoryId,
    from,
    to,
    currentPage,
    pathname,
    router,
    searchParams,
  ]);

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
      if (from && t.occurred_on < from) return false;
      if (to && t.occurred_on > to) return false;
      if (q) {
        const cat = categories.find((c) => c.id === t.category_id)?.name ?? "";
        if (
          !`${t.title ?? ""} ${t.description ?? ""} ${cat} ${t.amount}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [items, categories, deferredQuery, kind, accountId, categoryId, from, to]);

  const groups = useMemo(() => {
    const map = new Map<string, TransactionRecord[]>();
    for (const t of filtered) {
      const list = map.get(t.occurred_on) ?? [];
      list.push(t);
      map.set(t.occurred_on, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const activeFilters = [
    kind !== "all",
    accountId !== "all",
    categoryId !== "all",
    Boolean(from),
    Boolean(to),
  ].filter(Boolean).length;

  const clearAll = () => {
    setQuery("");
    setKind("all");
    setAccountId("all");
    setCategoryId("all");
    setFrom("");
    setTo("");
  };

  const totalIn = filtered
    .filter((t) => t.kind === "income")
    .reduce((s, t) => s + t.amount, 0);
  const totalOut = filtered
    .filter((t) => t.kind === "expense")
    .reduce((s, t) => s + t.amount, 0);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`${filtered.length} transactions`}
        title="Transactions"
        action={
          <button
            type="button"
            onClick={() => openNew()}
            className="press hidden items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-semibold text-gold-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:inline-flex"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add
            <kbd className="rounded bg-gold-foreground/10 px-1.5 text-xs">
              N
            </kbd>
          </button>
        }
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search transactions"
              placeholder="Search titles, descriptions, categories, amounts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-10 pl-9"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            aria-expanded={showFilters}
            aria-controls="tx-filters"
            className={cn(
              "press relative inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              showFilters && "bg-muted",
            )}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilters > 0 ? (
              <span className="flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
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
            className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-4"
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
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">
              In{" "}
              <span className="font-semibold text-income tabular-nums">
                {formatINR(totalIn)}
              </span>{" "}
              · Out{" "}
              <span className="font-semibold text-expense tabular-nums">
                {formatINR(totalOut)}
              </span>
            </span>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <X className="size-3.5" aria-hidden="true" />
              Clear all
            </button>
          </div>
        ) : null}
      </div>

      {groups.length === 0 ? (
        items.length === 0 ? (
          <EmptyState
            icon={<Plus className="size-6" aria-hidden="true" />}
            title="No transactions yet"
            message="Record your first expense, income, or transfer. You can pick a preset category or type a custom one."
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
        <div className="flex flex-col gap-5">
          {groups.map(([date, list]) => {
            const net = list.reduce(
              (s, t) =>
                s +
                (t.kind === "income"
                  ? t.amount
                  : t.kind === "expense"
                    ? -t.amount
                    : 0),
              0,
            );
            return (
              <section key={date} className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-2 text-xs font-medium text-muted-foreground">
                  <span>{dayHeading(date)}</span>
                  {net !== 0 ? (
                    <span
                      className={cn(
                        "tabular-nums",
                        net > 0 ? "text-income" : "text-muted-foreground",
                      )}
                    >
                      {net > 0 ? "+" : "−"}
                      {formatINR(Math.abs(net))}
                    </span>
                  ) : null}
                </div>
                <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card p-1">
                  <AnimatePresence initial={false}>
                    {list.map((tx) => (
                      <TransactionListRow
                        key={tx.id}
                        tx={tx}
                        showDelete
                        isNew={tx.id === recentCommitId}
                      />
                    ))}
                  </AnimatePresence>
                </ul>
              </section>
            );
          })}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2 text-sm text-muted-foreground">
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => {
                    const p = new URLSearchParams(searchParams.toString());
                    p.set("page", String(currentPage - 1));
                    router.push(`${pathname}?${p.toString()}`);
                  }}
                  className="press rounded-lg border border-border bg-card px-3 py-1.5 font-medium text-foreground disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => {
                    const p = new URLSearchParams(searchParams.toString());
                    p.set("page", String(currentPage + 1));
                    router.push(`${pathname}?${p.toString()}`);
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
