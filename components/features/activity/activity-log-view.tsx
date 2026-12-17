"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  FolderCog,
  Pencil,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  UserRound,
} from "lucide-react";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { Segmented } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import {
  isActivityEntryRetried,
  resolveActivityRetryPlan,
} from "@/lib/quick-add/outbox";
import { saveTransactionSchema } from "@/lib/validation/transactions";
import type {
  ActivityEntityType,
  ActivityLogRecord,
  ActivityLogStatus,
} from "@/lib/types/finance";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "succeeded" | "failed";
type EntityFilter = "all" | ActivityEntityType;

function actionMeta(action: string, status: ActivityLogStatus) {
  if (status === "failed" || action === "mutation.failed") {
    return {
      label: "Failed",
      icon: AlertTriangle,
      tone: "bg-destructive/12 text-destructive",
    };
  }
  if (action === "transaction.return_added") {
    return {
      label: "Return",
      icon: RotateCcw,
      tone: "bg-income/12 text-income",
    };
  }
  if (action === "transaction.return_deleted" || action === "person.share_settlement_deleted") {
    return {
      label: "Removed",
      icon: Trash2,
      tone: "bg-expense/12 text-expense",
    };
  }
  if (action === "person.share_settled" || action === "person.share_partial_settled" || action === "person.settled_all") {
    return {
      label: "Settled",
      icon: CheckCircle2,
      tone: "bg-income/12 text-income",
    };
  }
  if (action.endsWith(".deleted")) {
    return {
      label: "Deleted",
      icon: Trash2,
      tone: "bg-expense/12 text-expense",
    };
  }
  if (action.endsWith(".restored")) {
    return {
      label: "Restored",
      icon: RotateCcw,
      tone: "bg-income/12 text-income",
    };
  }
  if (action.endsWith(".category_updated")) {
    return {
      label: "Retagged",
      icon: Tag,
      tone: "bg-primary/12 text-primary",
    };
  }
  if (action.endsWith(".archived")) {
    return {
      label: "Archived",
      icon: Archive,
      tone: "bg-muted text-muted-foreground",
    };
  }
  if (action.endsWith(".created")) {
    return {
      label: "Added",
      icon: PlusCircle,
      tone: "bg-income/12 text-income",
    };
  }
  if (action.startsWith("profile.")) {
    return {
      label: "Profile",
      icon: UserRound,
      tone: "bg-primary/12 text-primary",
    };
  }
  if (action.startsWith("category.")) {
    return {
      label: "Category",
      icon: FolderCog,
      tone: "bg-primary/12 text-primary",
    };
  }
  return {
    label: "Updated",
    icon: Pencil,
    tone: "bg-muted text-foreground",
  };
}

const LEGACY_GENERIC_ERRORS = new Set([
  "Something went wrong while saving in the background.",
  "Something went wrong while updating tag in background.",
  "Something went wrong while deleting in the background.",
  "Something went wrong importing alerts in the background.",
]);

const STAGE_LABELS: Record<string, string> = {
  category_resolution: "Category lookup",
  db_insert: "Database insert",
  db_update: "Database update",
  db_delete: "Database delete",
  db_restore: "Database restore",
  fetch_existing: "Record lookup",
  shares_rpc: "People share tagging",
  client_catch: "Background request",
  server_exception: "Server action",
};

function pickNonEmptyString(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

function getFailureInfo(entry: ActivityLogRecord): {
  reason: string | null;
  meta: string[];
  isLegacyGeneric: boolean;
  isPartialWarning: boolean;
} {
  const details = entry.details ?? {};
  const primary =
    pickNonEmptyString(details.error) ??
    pickNonEmptyString(details.reason) ??
    pickNonEmptyString(details.message);
  const sharesError = pickNonEmptyString(details.shares_error);

  const meta: string[] = [];
  const stage = pickNonEmptyString(details.stage);
  if (stage) {
    meta.push(STAGE_LABELS[stage] ?? stage);
  }
  if (details.online === false) {
    meta.push("Offline");
  }
  const code = pickNonEmptyString(details.code);
  if (code && (!primary || !primary.includes(code))) {
    meta.push(`code ${code}`);
  }
  const digest = pickNonEmptyString(details.digest);
  if (digest && (!primary || !primary.includes(digest))) {
    meta.push(`ref ${digest}`);
  }
  const hint = pickNonEmptyString(details.hint);
  if (hint && (!primary || !primary.includes(hint))) {
    meta.push(hint);
  }

  if (entry.status === "failed") {
    const reason = primary ?? sharesError ?? "No error details were recorded for this failure.";
    return {
      reason,
      meta,
      isLegacyGeneric: primary ? LEGACY_GENERIC_ERRORS.has(primary) : false,
      isPartialWarning: false,
    };
  }

  if (sharesError) {
    return {
      reason: `Tagging people failed: ${sharesError}`,
      meta,
      isLegacyGeneric: false,
      isPartialWarning: true,
    };
  }

  return {
    reason: null,
    meta: [],
    isLegacyGeneric: false,
    isPartialWarning: false,
  };
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Read-only audit trail showing user actions and optimistic failure rollbacks. */
export function ActivityLogView({
  initialLogs,
}: {
  initialLogs: ActivityLogRecord[];
}) {
  const router = useRouter();
  const {
    activityEntries,
    outboxEntries,
    retriedActivityIds,
    retryAuditTransaction,
    openQuickExpense,
    openNew,
  } = useQuickAdd();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [entityFilter, setEntityFilter] = useState<EntityFilter>("all");
  const [query, setQuery] = useState("");
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const retriedIdSet = useMemo(
    () => new Set(retriedActivityIds),
    [retriedActivityIds],
  );

  const mergedLogs = useMemo(() => {
    const latestServerMs =
      initialLogs.length > 0 ? Date.parse(initialLogs[0].created_at) : 0;

    const liveNew = activityEntries.filter((entry) => {
      if (entry.status === "pending") return true;
      const entryMs = Date.parse(entry.created_at);
      if (entryMs <= latestServerMs) return false;
      return !initialLogs.some(
        (srv) =>
          srv.summary === entry.summary &&
          srv.status === entry.status &&
          Math.abs(Date.parse(srv.created_at) - entryMs) < 10_000,
      );
    });

    return [...liveNew, ...initialLogs];
  }, [activityEntries, initialLogs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mergedLogs.filter((item) => {
      if (statusFilter === "succeeded" && item.status !== "succeeded") {
        return false;
      }
      if (statusFilter === "failed" && item.status !== "failed") {
        return false;
      }
      if (entityFilter !== "all" && item.entity_type !== entityFilter) {
        return false;
      }
      if (q) {
        const failure = getFailureInfo(item);
        const occurredOn =
          typeof item.details?.occurred_on === "string"
            ? item.details.occurred_on
            : "";
        if (
          !`${item.summary} ${item.action} ${item.entity_type} ${failure.reason ?? ""} ${failure.meta.join(" ")} ${occurredOn}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [mergedLogs, statusFilter, entityFilter, query]);

  const succeededCount = mergedLogs.filter(
    (l) => l.status === "succeeded",
  ).length;
  const failedCount = mergedLogs.filter((l) => l.status === "failed").length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Read-only audit trail"
        title="Activity log"
      />

      <div className="grid grid-cols-3 divide-x divide-border rounded-2xl border border-border bg-card py-3 text-center">
        <div className="flex flex-col gap-0.5 px-2">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Events
          </span>
          <span className="font-heading text-base font-semibold tabular-nums">
            {mergedLogs.length}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 px-2">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Recorded
          </span>
          <span className="font-heading text-base font-semibold text-income tabular-nums">
            {succeededCount}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 px-2">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Failures
          </span>
          <span
            className={cn(
              "font-heading text-base font-semibold tabular-nums",
              failedCount > 0 ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {failedCount}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search audit log"
              placeholder="Search actions, titles, amounts, or errors…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-9.5 pl-9"
            />
          </div>

          <Segmented<StatusFilter>
            label="Filter by outcome"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "all", label: "All" },
              { value: "succeeded", label: "Recorded" },
              { value: "failed", label: "Failed" },
            ]}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", "Everything"],
              ["transaction", "Transactions"],
              ["category", "Categories"],
              ["account", "Accounts"],
              ["person", "People"],
              ["profile", "Profile"],
            ] as const
          ).map(([val, label]) => {
            const active = entityFilter === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => setEntityFilter(val)}
                className={cn(
                  "press rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
            <Clock className="size-6" aria-hidden="true" />
          </div>
          <div className="flex max-w-sm flex-col gap-1">
            <h3 className="font-heading text-base font-semibold">
              {mergedLogs.length === 0
                ? "No activity recorded yet"
                : "No matching audit entries"}
            </h3>
            <p className="text-sm text-muted-foreground">
              {mergedLogs.length === 0
                ? "Changes you make across transactions, categories, and accounts appear here automatically for audit tracking."
                : "Try adjusting your search or filter selections."}
            </p>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {filtered.map((entry) => {
            const meta = actionMeta(entry.action, entry.status);
            const Icon = meta.icon;
            const failure = getFailureInfo(entry);
            const occurredOn =
              typeof entry.details?.occurred_on === "string"
                ? entry.details.occurred_on
                : null;
            const alreadyRetried = isActivityEntryRetried(
              entry,
              mergedLogs,
              retriedIdSet,
            );
            const retryPlan = alreadyRetried
              ? null
              : resolveActivityRetryPlan(entry, outboxEntries, (raw) => {
                  const parsed = saveTransactionSchema.safeParse(raw);
                  return parsed.success ? parsed.data : null;
                });
            const isRetrying = retryingId === entry.id;

            async function handleRetry() {
              if (!retryPlan || isRetrying) return;
              if (retryPlan.mode === "direct") {
                setRetryingId(entry.id);
                try {
                  const ok = await retryAuditTransaction(retryPlan.payload, {
                    label: retryPlan.label,
                    outboxId: retryPlan.outboxId,
                    retryActivityId: entry.id,
                  });
                  if (ok) {
                    router.refresh();
                  }
                } finally {
                  setRetryingId((curr) => (curr === entry.id ? null : curr));
                }
                return;
              }

              if (retryPlan.kind === "expense") {
                openQuickExpense({
                  date: retryPlan.occurredOn,
                  initialInput: retryPlan.title
                    ? `${retryPlan.amount} ${retryPlan.title}`
                    : String(retryPlan.amount),
                  retryActivityId: entry.id,
                });
              } else {
                openNew(retryPlan.kind, {
                  amount: retryPlan.amount,
                  title: retryPlan.title,
                  occurredOn: retryPlan.occurredOn,
                  retryActivityId: entry.id,
                });
              }
            }

            return (
              <li
                key={entry.id}
                className="flex items-start gap-3 px-4 py-3.5"
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
                    meta.tone,
                  )}
                  aria-hidden="true"
                >
                  <Icon className="size-4" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">
                      {entry.summary}
                    </p>
                    {entry.status === "pending" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-[11px] font-medium text-primary">
                        <Clock className="size-3" aria-hidden="true" />
                        Syncing…
                      </span>
                    ) : entry.status === "failed" ? (
                      alreadyRetried ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-income/12 px-2 py-0.5 text-[11px] font-medium text-income">
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                          Retried · Saved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/12 px-2 py-0.5 text-[11px] font-semibold text-destructive">
                          <AlertTriangle className="size-3" aria-hidden="true" />
                          Failed · Reverted
                        </span>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-income/12 px-2 py-0.5 text-[11px] font-medium text-income">
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        Recorded
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground/80">
                      {meta.label}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{entry.entity_type}</span>
                    {occurredOn ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Entry date {occurredOn}</span>
                      </>
                    ) : null}
                    <span aria-hidden="true">·</span>
                    <time dateTime={entry.created_at} className="tabular-nums">
                      {formatTimestamp(entry.created_at)}
                    </time>
                  </div>

                  {failure.reason ? (
                    <div
                      role="note"
                      className={cn(
                        "mt-2 flex flex-wrap items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs",
                        failure.isPartialWarning
                          ? "bg-warn/10 text-gold-foreground dark:text-warn"
                          : "bg-destructive/10 text-destructive",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p>
                          <span className="font-semibold">
                            {failure.isPartialWarning ? "Warning:" : "Reason:"}
                          </span>{" "}
                          {failure.reason}
                        </p>
                        {failure.meta.length > 0 ? (
                          <p className="mt-0.5 text-[11px] opacity-80">
                            {failure.meta.join(" · ")}
                          </p>
                        ) : null}
                        {failure.isLegacyGeneric ? (
                          <p className="mt-0.5 text-[11px] opacity-80">
                            Older entry captured before detailed error reasons were recorded.
                          </p>
                        ) : null}
                      </div>

                      {retryPlan ? (
                        <button
                          type="button"
                          onClick={() => void handleRetry()}
                          disabled={isRetrying}
                          className="press inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-destructive/25 bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-xs transition-colors hover:bg-muted disabled:opacity-50"
                        >
                          <RefreshCw
                            className={cn("size-3", isRetrying && "animate-spin")}
                            aria-hidden="true"
                          />
                          {isRetrying
                            ? "Retrying…"
                            : retryPlan.mode === "direct"
                              ? "Retry"
                              : "Review & retry"}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
