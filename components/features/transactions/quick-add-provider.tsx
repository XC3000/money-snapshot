"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { logFailedMutationAction } from "@/lib/actions/activity";
import { saveTransactionAction } from "@/lib/actions/transactions";
import { extractErrorDetails, extractErrorReason } from "@/lib/format/error";
import {
  isTransientTransportError,
  loadTransactionOutbox,
  removeTransactionOutbox,
  retryOnTransportError,
  upsertTransactionOutbox,
  type OutboxTransactionEntry,
} from "@/lib/quick-add/outbox";
import type {
  AccountRecord,
  ActivityEntityType,
  ActivityLogRecord,
  CategoryRecord,
  PersonRecord,
  TransactionKind,
  TransactionRecord,
} from "@/lib/types/finance";
import type { SaveTransactionInput } from "@/lib/validation/transactions";

export interface OptimisticTransactionEvent {
  type: "upsert_optimistic" | "commit" | "rollback" | "delete" | "restore";
  tempId?: string;
  transaction: TransactionRecord;
  /** Original transaction snapshot used to restore state cleanly on edit/retag failure. */
  previousTransaction?: TransactionRecord;
}

export interface OptimisticActivityInput {
  tempKey: string;
  action: string;
  entityType: ActivityEntityType;
  entityId?: string | null;
  summary: string;
  details?: Record<string, unknown>;
}

/**
 * Shared state reducer for optimistic transaction lists across Dashboard,
 * Transactions, and Month view. Supports clean rollback for both new temp rows
 * and edited existing rows (`previousTransaction`).
 */
export function applyOptimisticTransactionEvent(
  prev: TransactionRecord[],
  event: OptimisticTransactionEvent,
  options?: { fitsScope?: (tx: TransactionRecord) => boolean },
): TransactionRecord[] {
  const fits = options?.fitsScope ?? (() => true);

  if (event.type === "upsert_optimistic") {
    if (!fits(event.transaction)) {
      return prev.filter((t) => t.id !== event.transaction.id);
    }
    const exists = prev.some((t) => t.id === event.transaction.id);
    if (exists) {
      return prev.map((t) =>
        t.id === event.transaction.id ? event.transaction : t,
      );
    }
    return [event.transaction, ...prev];
  }

  if (event.type === "commit") {
    const withoutTemp = prev.filter(
      (t) => t.id !== event.tempId && t.id !== event.transaction.id,
    );
    if (!fits(event.transaction)) return withoutTemp;
    return [event.transaction, ...withoutTemp].sort((a, b) =>
      b.occurred_on.localeCompare(a.occurred_on),
    );
  }

  if (event.type === "rollback") {
    if (event.previousTransaction) {
      const prevTx = event.previousTransaction;
      const withoutTemp = prev.filter((t) => t.id !== event.tempId);
      if (!fits(prevTx)) return withoutTemp;
      const exists = withoutTemp.some((t) => t.id === prevTx.id);
      if (exists) {
        return withoutTemp.map((t) => (t.id === prevTx.id ? prevTx : t));
      }
      return [prevTx, ...withoutTemp].sort((a, b) =>
        b.occurred_on.localeCompare(a.occurred_on),
      );
    }
    return prev.filter((t) => t.id !== event.tempId);
  }

  if (event.type === "delete") {
    return prev.filter((t) => t.id !== event.transaction.id);
  }

  if (event.type === "restore") {
    if (!fits(event.transaction)) return prev;
    const without = prev.filter((t) => t.id !== event.transaction.id);
    return [event.transaction, ...without].sort((a, b) =>
      b.occurred_on.localeCompare(a.occurred_on),
    );
  }

  return prev;
}

type Listener = (event: OptimisticTransactionEvent) => void;

export interface QuickExpenseDefaults {
  /** Pre-selected date (yyyy-MM-dd), e.g. the day selected in Month view. */
  date?: string;
}

export interface DeleteTransactionRequest {
  transaction: TransactionRecord;
  onConfirmed?: () => void;
}

export interface CategoryChangeRequest {
  transaction: TransactionRecord;
  nextCategory: CategoryRecord | null;
  customCategoryName?: string;
}

export interface SaveTransactionBackgroundInput {
  payload: SaveTransactionInput;
  tempId: string;
  optimisticTx: TransactionRecord;
  previousTransaction?: TransactionRecord;
  activityKey: string;
  /** Human-readable description used in retry/flush toasts (e.g. "expense ₹370.00 · fever medicine"). */
  label: string;
  /** Audit summary logged when saving fails (e.g. "Failed to add expense ₹370.00 · fever medicine"). */
  failureSummary: string;
}

interface QuickAddContextValue {
  accounts: AccountRecord[];
  syncAccountsLocal: (nextAccounts: AccountRecord[]) => void;
  categories: CategoryRecord[];
  /** All people (incl. archived) for tagging + display. */
  people: PersonRecord[];
  upsertPersonLocal: (person: PersonRecord) => void;
  removePersonLocal: (personId: string) => void;
  openNew: (defaultKind?: TransactionKind) => void;
  openEdit: (tx: TransactionRecord) => void;
  close: () => void;
  isOpen: boolean;
  isQuickExpenseOpen: boolean;
  quickExpenseDefaults: QuickExpenseDefaults;
  openQuickExpense: (defaults?: QuickExpenseDefaults) => void;
  closeQuickExpense: () => void;
  editing: TransactionRecord | null;
  defaultKind: TransactionKind;
  deleteRequest: DeleteTransactionRequest | null;
  requestDeleteTransaction: (
    tx: TransactionRecord,
    onConfirmed?: () => void,
  ) => void;
  clearDeleteTransaction: () => void;
  categoryChangeRequest: CategoryChangeRequest | null;
  requestCategoryChange: (request: CategoryChangeRequest) => void;
  clearCategoryChange: () => void;
  addCategoryLocal: (category: CategoryRecord) => void;
  updateCategoryLocal: (category: CategoryRecord) => void;
  removeCategoryLocal: (categoryId: string) => void;
  emitTransactionEvent: (event: OptimisticTransactionEvent) => void;
  subscribeTransactionEvents: (listener: Listener) => () => void;
  activityEntries: ActivityLogRecord[];
  pushOptimisticActivity: (entry: OptimisticActivityInput) => void;
  resolveOptimisticActivity: (
    tempKey: string,
    resolution: {
      status: "succeeded" | "failed";
      entityId?: string | null;
      errorMessage?: string;
      errorDetails?: Record<string, unknown>;
    },
  ) => void;
  /** True while any editor, sheet or confirm dialog is open. */
  isBusy: boolean;
  /** True while an optimistic write has not yet committed or rolled back. */
  hasPendingWrites: () => boolean;
  /** Runs a transaction save with transport retries, outbox fallback, and Retry toast. */
  saveTransactionInBackground: (
    input: SaveTransactionBackgroundInput,
  ) => Promise<void>;
}

/** Safety net: an optimistic write that never settles stops blocking after this. */
const PENDING_WRITE_TIMEOUT_MS = 20_000;

const QuickAddContext = createContext<QuickAddContextValue | null>(null);

export function QuickAddProvider({
  initialAccounts,
  initialCategories,
  initialPeople = [],
  children,
}: {
  initialAccounts: AccountRecord[];
  initialCategories: CategoryRecord[];
  initialPeople?: PersonRecord[];
  children: ReactNode;
}) {
  const [people, setPeople] = useState<PersonRecord[]>(initialPeople);
  useEffect(() => {
    setPeople(initialPeople);
  }, [initialPeople]);
  const upsertPersonLocal = useCallback((person: PersonRecord) => {
    setPeople((prev) => {
      const next = prev.some((p) => p.id === person.id)
        ? prev.map((p) => (p.id === person.id ? person : p))
        : [...prev, person];
      return next.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
    });
  }, []);
  const removePersonLocal = useCallback((personId: string) => {
    setPeople((prev) => prev.filter((p) => p.id !== personId));
  }, []);
  const [accounts, setAccounts] = useState<AccountRecord[]>(initialAccounts);
  const syncAccountsLocal = useCallback((nextAccounts: AccountRecord[]) => {
    setAccounts(nextAccounts);
  }, []);
  const [categories, setCategories] =
    useState<CategoryRecord[]>(initialCategories);
  const [isOpen, setIsOpen] = useState(false);
  const [isQuickExpenseOpen, setIsQuickExpenseOpen] = useState(false);
  const [quickExpenseDefaults, setQuickExpenseDefaults] =
    useState<QuickExpenseDefaults>({});
  const [editing, setEditing] = useState<TransactionRecord | null>(null);
  const [defaultKind, setDefaultKind] = useState<TransactionKind>("expense");
  const [deleteRequest, setDeleteRequest] =
    useState<DeleteTransactionRequest | null>(null);
  const [categoryChangeRequest, setCategoryChangeRequest] =
    useState<CategoryChangeRequest | null>(null);
  const [activityEntries, setActivityEntries] = useState<ActivityLogRecord[]>(
    [],
  );

  const listenersRef = useRef(new Set<Listener>());
  const pendingWritesRef = useRef(new Map<string, number>());
  const flushingOutboxRef = useRef(false);

  useEffect(() => {
    setAccounts(initialAccounts);
  }, [initialAccounts]);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  const openNew = useCallback((kind: TransactionKind = "expense") => {
    setEditing(null);
    setDefaultKind(kind);
    setIsOpen(true);
  }, []);

  const openEdit = useCallback((tx: TransactionRecord) => {
    setEditing(tx);
    setDefaultKind(tx.kind);
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const openQuickExpense = useCallback((defaults?: QuickExpenseDefaults) => {
    // Guard against being wired straight to onClick (receives an event).
    const date =
      defaults && typeof defaults === "object" && "date" in defaults
        ? defaults.date
        : undefined;
    setQuickExpenseDefaults(date ? { date } : {});
    setIsOpen(false);
    setIsQuickExpenseOpen(true);
  }, []);

  const closeQuickExpense = useCallback(() => {
    setIsQuickExpenseOpen(false);
  }, []);

  const requestDeleteTransaction = useCallback(
    (transaction: TransactionRecord, onConfirmed?: () => void) => {
      setDeleteRequest({ transaction, onConfirmed });
    },
    [],
  );

  const clearDeleteTransaction = useCallback(() => {
    setDeleteRequest(null);
  }, []);

  const requestCategoryChange = useCallback(
    (request: CategoryChangeRequest) => {
      setCategoryChangeRequest(request);
    },
    [],
  );

  const clearCategoryChange = useCallback(() => {
    setCategoryChangeRequest(null);
  }, []);

  const addCategoryLocal = useCallback((category: CategoryRecord) => {
    setCategories((prev) => {
      if (prev.some((c) => c.id === category.id)) return prev;
      return [...prev, category];
    });
  }, []);

  const updateCategoryLocal = useCallback((category: CategoryRecord) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === category.id ? category : c)),
    );
  }, []);

  const removeCategoryLocal = useCallback((categoryId: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== categoryId));
  }, []);

  const emitTransactionEvent = useCallback(
    (event: OptimisticTransactionEvent) => {
      const writeKey = event.tempId ?? event.transaction.id;
      if (writeKey) {
        if (event.type === "upsert_optimistic" || event.type === "delete") {
          pendingWritesRef.current.set(writeKey, Date.now());
        } else if (
          event.type === "commit" ||
          event.type === "rollback" ||
          event.type === "restore"
        ) {
          pendingWritesRef.current.delete(writeKey);
        }
      }
      listenersRef.current.forEach((listener) => listener(event));
    },
    [],
  );

  const pushOptimisticActivity = useCallback(
    (entry: OptimisticActivityInput) => {
      const record: ActivityLogRecord = {
        id: entry.tempKey,
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId ?? null,
        status: "pending",
        summary: entry.summary,
        details: entry.details ?? {},
        created_at: new Date().toISOString(),
      };
      setActivityEntries((prev) => [record, ...prev].slice(0, 60));
    },
    [],
  );

  const resolveOptimisticActivity = useCallback(
    (
      tempKey: string,
      resolution: {
        status: "succeeded" | "failed";
        entityId?: string | null;
        errorMessage?: string;
        errorDetails?: Record<string, unknown>;
      },
    ) => {
      setActivityEntries((prev) =>
        prev.map((item) => {
          if (item.id !== tempKey) return item;
          return {
            ...item,
            status: resolution.status,
            entity_id: resolution.entityId ?? item.entity_id,
            action:
              resolution.status === "failed" ? "mutation.failed" : item.action,
            details:
              resolution.errorMessage || resolution.errorDetails
                ? {
                    ...item.details,
                    ...(resolution.errorDetails ?? {}),
                    ...(resolution.errorMessage
                      ? { error: resolution.errorMessage }
                      : {}),
                  }
                : item.details,
          };
        }),
      );
    },
    [],
  );

  const subscribeTransactionEvents = useCallback((listener: Listener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const hasPendingWrites = useCallback(() => {
    const now = Date.now();
    for (const [id, startedAt] of pendingWritesRef.current) {
      if (now - startedAt > PENDING_WRITE_TIMEOUT_MS) {
        pendingWritesRef.current.delete(id);
      }
    }
    return pendingWritesRef.current.size > 0;
  }, []);

  const retryQueuedTransaction = useCallback(
    async (outboxId: string): Promise<void> => {
      const entry = loadTransactionOutbox().find((item) => item.id === outboxId);
      if (!entry) return;

      try {
        const result = await retryOnTransportError(
          () => saveTransactionAction(entry.payload),
          { delaysMs: [400] },
        );

        if (!result.ok || !result.transaction) {
          removeTransactionOutbox(entry.id);
          const msg = result.error ?? "Could not save transaction.";
          toast.error(`${msg} Removed from retry queue.`);
          return;
        }

        removeTransactionOutbox(entry.id);
        if (result.createdCategory) {
          addCategoryLocal(result.createdCategory);
        }
        if (result.sharesError) {
          toast.error(`Saved, but tagging people failed: ${result.sharesError}`);
        }
        emitTransactionEvent({
          type: "commit",
          transaction: result.transaction,
        });
        toast.success(`Saved ${entry.label}`);
      } catch (err) {
        const msg = extractErrorReason(
          err,
          "Unexpected network or server failure while saving.",
        );
        upsertTransactionOutbox({ ...entry, lastError: msg });
        toast.error(
          `${msg} Saved locally — tap Retry or it will sync when back online.`,
          {
            duration: 10_000,
            action: {
              label: "Retry",
              onClick: () => {
                void retryQueuedTransaction(entry.id);
              },
            },
          },
        );
      }
    },
    [addCategoryLocal, emitTransactionEvent],
  );

  const flushTransactionOutbox = useCallback(async () => {
    if (flushingOutboxRef.current) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;

    const entries = loadTransactionOutbox();
    if (entries.length === 0) return;

    flushingOutboxRef.current = true;
    try {
      let savedCount = 0;
      let lastSavedLabel = "";

      for (const entry of entries) {
        try {
          const result = await saveTransactionAction(entry.payload);
          if (!result.ok || !result.transaction) {
            removeTransactionOutbox(entry.id);
            toast.error(
              `${result.error ?? "Could not save queued transaction."} Removed from retry queue.`,
            );
            continue;
          }

          removeTransactionOutbox(entry.id);
          if (result.createdCategory) {
            addCategoryLocal(result.createdCategory);
          }
          emitTransactionEvent({
            type: "commit",
            transaction: result.transaction,
          });
          savedCount += 1;
          lastSavedLabel = entry.label;
        } catch (err) {
          const msg = extractErrorReason(
            err,
            "Unexpected network or server failure while saving.",
          );
          upsertTransactionOutbox({ ...entry, lastError: msg });
          if (isTransientTransportError(err)) {
            break;
          }
        }
      }

      if (savedCount === 1) {
        toast.success(`Saved queued ${lastSavedLabel}`);
      } else if (savedCount > 1) {
        toast.success(`Saved ${savedCount} queued transactions`);
      }
    } finally {
      flushingOutboxRef.current = false;
    }
  }, [addCategoryLocal, emitTransactionEvent]);

  useEffect(() => {
    void flushTransactionOutbox();

    const handleResume = () => {
      if (document.visibilityState === "hidden") return;
      void flushTransactionOutbox();
    };

    window.addEventListener("online", handleResume);
    window.addEventListener("focus", handleResume);
    document.addEventListener("visibilitychange", handleResume);
    return () => {
      window.removeEventListener("online", handleResume);
      window.removeEventListener("focus", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [flushTransactionOutbox]);

  const saveTransactionInBackground = useCallback(
    async ({
      payload,
      tempId,
      optimisticTx,
      previousTransaction,
      activityKey,
      label,
      failureSummary,
    }: SaveTransactionBackgroundInput) => {
      const outboxId = payload.clientRequestId ?? payload.id ?? tempId;

      try {
        const result = await retryOnTransportError(() =>
          saveTransactionAction(payload),
        );

        if (!result.ok || !result.transaction) {
          removeTransactionOutbox(outboxId);
          emitTransactionEvent({
            type: "rollback",
            tempId,
            transaction: optimisticTx,
            previousTransaction,
          });
          const msg = result.error ?? "Could not save transaction.";
          resolveOptimisticActivity(activityKey, {
            status: "failed",
            errorMessage: msg,
          });
          toast.error(`${msg} Changes were reverted.`);
          return;
        }

        removeTransactionOutbox(outboxId);
        if (result.createdCategory) {
          addCategoryLocal(result.createdCategory);
        }
        if (result.sharesError) {
          toast.error(`Saved, but tagging people failed: ${result.sharesError}`);
        }
        emitTransactionEvent({
          type: "commit",
          tempId,
          transaction: result.transaction,
        });
        resolveOptimisticActivity(activityKey, {
          status: "succeeded",
          entityId: result.transaction.id,
        });
      } catch (err) {
        emitTransactionEvent({
          type: "rollback",
          tempId,
          transaction: optimisticTx,
          previousTransaction,
        });
        const msg = extractErrorReason(
          err,
          "Unexpected network or server failure while saving.",
        );
        const errorDetails = {
          ...extractErrorDetails(err),
          stage: "client_catch",
        };
        const isTransport = isTransientTransportError(err);

        resolveOptimisticActivity(activityKey, {
          status: "failed",
          errorMessage: msg,
          errorDetails,
        });
        void logFailedMutationAction({
          entityType: "transaction",
          entityId: payload.id ?? null,
          summary: failureSummary,
          errorMessage: msg,
          details: {
            amount: optimisticTx.amount,
            kind: optimisticTx.kind,
            occurred_on: optimisticTx.occurred_on,
            ...(isTransport ? { queued_outbox: true } : {}),
            ...errorDetails,
          },
        });

        if (isTransport) {
          const entry: OutboxTransactionEntry = {
            id: outboxId,
            payload,
            label,
            isEdit: Boolean(payload.id),
            queuedAt: new Date().toISOString(),
            lastError: msg,
          };
          upsertTransactionOutbox(entry);
          toast.error(
            `${msg} Saved locally — tap Retry or it will sync when back online.`,
            {
              duration: 10_000,
              action: {
                label: "Retry",
                onClick: () => {
                  void retryQueuedTransaction(outboxId);
                },
              },
            },
          );
          return;
        }

        toast.error(`${msg} Changes were reverted.`);
      }
    },
    [
      addCategoryLocal,
      emitTransactionEvent,
      resolveOptimisticActivity,
      retryQueuedTransaction,
    ],
  );

  const isBusy =
    isOpen ||
    isQuickExpenseOpen ||
    deleteRequest !== null ||
    categoryChangeRequest !== null;

  const value = useMemo<QuickAddContextValue>(
    () => ({
      accounts,
      syncAccountsLocal,
      categories,
      people,
      upsertPersonLocal,
      removePersonLocal,
      openNew,
      openEdit,
      close,
      isOpen,
      isQuickExpenseOpen,
      quickExpenseDefaults,
      openQuickExpense,
      closeQuickExpense,
      editing,
      defaultKind,
      deleteRequest,
      requestDeleteTransaction,
      clearDeleteTransaction,
      categoryChangeRequest,
      requestCategoryChange,
      clearCategoryChange,
      addCategoryLocal,
      updateCategoryLocal,
      removeCategoryLocal,
      emitTransactionEvent,
      subscribeTransactionEvents,
      activityEntries,
      pushOptimisticActivity,
      resolveOptimisticActivity,
      isBusy,
      hasPendingWrites,
      saveTransactionInBackground,
    }),
    [
      accounts,
      syncAccountsLocal,
      categories,
      people,
      upsertPersonLocal,
      removePersonLocal,
      openNew,
      openEdit,
      close,
      isOpen,
      isQuickExpenseOpen,
      quickExpenseDefaults,
      openQuickExpense,
      closeQuickExpense,
      editing,
      defaultKind,
      deleteRequest,
      requestDeleteTransaction,
      clearDeleteTransaction,
      categoryChangeRequest,
      requestCategoryChange,
      clearCategoryChange,
      addCategoryLocal,
      updateCategoryLocal,
      removeCategoryLocal,
      emitTransactionEvent,
      subscribeTransactionEvents,
      activityEntries,
      pushOptimisticActivity,
      resolveOptimisticActivity,
      isBusy,
      hasPendingWrites,
      saveTransactionInBackground,
    ],
  );

  return (
    <QuickAddContext.Provider value={value}>
      {children}
    </QuickAddContext.Provider>
  );
}

export function useQuickAdd() {
  const ctx = useContext(QuickAddContext);
  if (!ctx) {
    throw new Error("useQuickAdd must be used inside QuickAddProvider");
  }
  return ctx;
}
