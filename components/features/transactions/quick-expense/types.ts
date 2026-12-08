import type { DateMatch } from "@/lib/parsers/natural-date";
import type { AccountRecord, CategoryRecord } from "@/lib/types/finance";

export type DateSource = "typed" | "manual" | "context" | "default";
export type CategorySource =
  | "hashtag"
  | "learned"
  | "keyword"
  | "manual"
  | "new"
  | "fallback";
export type AccountSource = "mention" | "manual" | "remembered" | "default";

/** The fully-resolved expense: parsed values with manual overrides applied. */
export interface EffectiveQuickExpense {
  amount: number | null;
  occurredOn: string;
  dateLabel: string;
  dateSource: DateSource;
  date: DateMatch | null;
  isFutureDate: boolean;

  category: CategoryRecord | null;
  categorySource: CategorySource;
  categoryMatchedBy: string | null;
  /** Set when `#tag` matched nothing and will be created on save. */
  newCategoryName: string | null;

  account: AccountRecord | null;
  accountSource: AccountSource;
  unmatchedMention: string | null;

  title: string;
  description: string;
  descriptionOverridden: boolean;
}

export interface QuickExpenseOverrides {
  date?: string;
  categoryId?: string;
  accountId?: string;
  description?: string;
  /** What the typed text said when each override was made (see `baselines`). */
  bases?: { date?: string | null; category?: string; account?: string };
}
