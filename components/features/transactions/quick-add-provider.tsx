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
  CategoryRecord,
  TransactionKind,
  TransactionRecord,
} from "@/lib/types/finance";

export interface OptimisticTransactionEvent {
  type: "upsert_optimistic" | "commit" | "rollback" | "delete" | "restore";
  tempId?: string;
  transaction: TransactionRecord;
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
  categories: CategoryRecord[];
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
}

const QuickAddContext = createContext<QuickAddContextValue | null>(null);

export function QuickAddProvider({
  initialAccounts,
  initialCategories,
  children,
}: {
  initialAccounts: AccountRecord[];
  initialCategories: CategoryRecord[];
  children: ReactNode;
}) {
  const [accounts, setAccounts] = useState<AccountRecord[]>(initialAccounts);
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

  const listenersRef = useRef(new Set<Listener>());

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
      listenersRef.current.forEach((listener) => listener(event));
    },
    [],
  );

  const subscribeTransactionEvents = useCallback((listener: Listener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const value = useMemo<QuickAddContextValue>(
    () => ({
      accounts,
      categories,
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
    }),
    [
      accounts,
      categories,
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
