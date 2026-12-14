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
import type {
  AccountRecord,
  ActivityEntityType,
  ActivityLogRecord,
  CategoryRecord,
  PersonRecord,
  TransactionKind,
  TransactionRecord,
} from "@/lib/types/finance";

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
