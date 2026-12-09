"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_SPLIT_TARGETS,
  getCategorySplitBucket,
} from "@/lib/analytics/budget-split";
import type {
  MonthlySplitPlan,
  SplitBucket,
  SplitTargets,
} from "@/lib/types/budget-split";
import type { CategoryRecord } from "@/lib/types/finance";

interface SplitPlanPatch {
  income?: number;
  fixedExpenses?: number;
  targets?: SplitTargets;
}

interface BudgetSplitContextValue {
  plansByMonth: Record<string, MonthlySplitPlan>;
  bucketOverrides: Record<string, SplitBucket>;
  getPlan: (monthKey: string) => MonthlySplitPlan | undefined;
  upsertPlan: (monthKey: string, patch: SplitPlanPatch) => void;
  copyPreviousMonthPlan: (monthKey: string, prevMonthKey: string) => boolean;
  saveReflection: (
    monthKey: string,
    payload: { reflectionWentWell: string; reflectionImprove: string },
    fallbackSeed?: SplitPlanPatch,
  ) => void;
  setCategoryBucket: (categoryId: string, bucket: SplitBucket) => void;
  getCategoryBucket: (
    category: Pick<CategoryRecord, "id" | "name" | "kind"> | undefined,
  ) => SplitBucket;
}

const BudgetSplitContext = createContext<BudgetSplitContextValue | null>(null);

function createEmptySplitPlan(monthKey: string): MonthlySplitPlan {
  return {
    monthKey,
    income: 0,
    fixedExpenses: 0,
    targets: { ...DEFAULT_SPLIT_TARGETS },
    reflectionWentWell: "",
    reflectionImprove: "",
    reflectionCompletedAt: null,
  };
}

export function BudgetSplitProvider({ children }: { children: ReactNode }) {
  const [plansByMonth, setPlansByMonth] = useState<
    Record<string, MonthlySplitPlan>
  >({});
  const [bucketOverrides, setBucketOverrides] = useState<
    Record<string, SplitBucket>
  >({});

  const getPlan = useCallback(
    (monthKey: string) => plansByMonth[monthKey],
    [plansByMonth],
  );

  const upsertPlan = useCallback((monthKey: string, patch: SplitPlanPatch) => {
    setPlansByMonth((prev) => {
      const existing = prev[monthKey] ?? createEmptySplitPlan(monthKey);
      return {
        ...prev,
        [monthKey]: {
          ...existing,
          income: patch.income !== undefined ? patch.income : existing.income,
          fixedExpenses:
            patch.fixedExpenses !== undefined
              ? patch.fixedExpenses
              : existing.fixedExpenses,
          targets: patch.targets
            ? { ...patch.targets }
            : existing.targets,
          monthKey,
        },
      };
    });
  }, []);

  const copyPreviousMonthPlan = useCallback(
    (monthKey: string, prevMonthKey: string): boolean => {
      let copied = false;
      setPlansByMonth((prev) => {
        const source = prev[prevMonthKey];
        if (!source) return prev;
        copied = true;
        const existing = prev[monthKey] ?? createEmptySplitPlan(monthKey);
        return {
          ...prev,
          [monthKey]: {
            ...existing,
            income: source.income,
            fixedExpenses: source.fixedExpenses,
            targets: { ...source.targets },
          },
        };
      });
      return copied;
    },
    [],
  );

  const saveReflection = useCallback(
    (
      monthKey: string,
      payload: { reflectionWentWell: string; reflectionImprove: string },
      fallbackSeed?: SplitPlanPatch,
    ) => {
      setPlansByMonth((prev) => {
        const existing = prev[monthKey] ?? {
          ...createEmptySplitPlan(monthKey),
          income: fallbackSeed?.income ?? 0,
          fixedExpenses: fallbackSeed?.fixedExpenses ?? 0,
          targets: fallbackSeed?.targets
            ? { ...fallbackSeed.targets }
            : { ...DEFAULT_SPLIT_TARGETS },
        };
        return {
          ...prev,
          [monthKey]: {
            ...existing,
            reflectionWentWell: payload.reflectionWentWell,
            reflectionImprove: payload.reflectionImprove,
            reflectionCompletedAt: new Date().toISOString(),
          },
        };
      });
    },
    [],
  );

  const setCategoryBucket = useCallback(
    (categoryId: string, bucket: SplitBucket) => {
      setBucketOverrides((prev) => ({
        ...prev,
        [categoryId]: bucket,
      }));
    },
    [],
  );

  const getCategoryBucket = useCallback(
    (category: Pick<CategoryRecord, "id" | "name" | "kind"> | undefined) =>
      getCategorySplitBucket(category, bucketOverrides),
    [bucketOverrides],
  );

  const value = useMemo<BudgetSplitContextValue>(
    () => ({
      plansByMonth,
      bucketOverrides,
      getPlan,
      upsertPlan,
      copyPreviousMonthPlan,
      saveReflection,
      setCategoryBucket,
      getCategoryBucket,
    }),
    [
      plansByMonth,
      bucketOverrides,
      getPlan,
      upsertPlan,
      copyPreviousMonthPlan,
      saveReflection,
      setCategoryBucket,
      getCategoryBucket,
    ],
  );

  return (
    <BudgetSplitContext.Provider value={value}>
      {children}
    </BudgetSplitContext.Provider>
  );
}

export function useBudgetSplit() {
  const ctx = useContext(BudgetSplitContext);
  if (!ctx) {
    throw new Error("useBudgetSplit must be used within BudgetSplitProvider");
  }
  return ctx;
}
