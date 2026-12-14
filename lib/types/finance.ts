export type AccountType =
  | "bank"
  | "cash"
  | "card"
  | "upi_wallet"
  | "investment";

export type CategoryKind = "income" | "expense";

export type TransactionKind = "income" | "expense" | "transfer";

export interface AccountRecord {
  id: string;
  name: string;
  type: AccountType;
  opening_balance: number;
  current_balance: number;
  archived: boolean;
  is_default: boolean;
  created_at: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  is_default: boolean;
}

export interface SharedSettlementMeta {
  share_id: string;
  owner_name: string;
  category_name: string | null;
  original_occurred_on: string;
  original_total_amount: number;
  settled_at: string;
  note?: string | null;
}

export interface TransactionReturnShare {
  person_id: string;
  amount: number;
}

export interface TransactionReturn {
  id: string;
  account_id: string;
  amount: number;
  occurred_at: string;
  note: string | null;
  allocations: TransactionReturnShare[];
}

export interface TransactionShareSettlement {
  id: string;
  person_id: string;
  amount: number;
  settled_at: string;
  note: string | null;
}

export interface TransactionRecord {
  id: string;
  account_id: string;
  category_id: string | null;
  kind: TransactionKind;
  amount: number;
  occurred_on: string;
  title: string | null;
  description: string | null;
  transfer_account_id: string | null;
  created_at: string;
  /** People tagged on this expense with their custom share ("owes me"). */
  shares?: TransactionShare[];
  /** Timestamped returns/refunds recorded against this expense. */
  returns?: TransactionReturn[];
  /** Timestamped partial/full settlements recorded against tagged shares. */
  settlements?: TransactionShareSettlement[];
  /** Present on read-only expenses auto-debited from another user's settled share. */
  shared_settlement?: SharedSettlementMeta;
}

export interface PersonRecord {
  id: string;
  name: string;
  email: string | null;
  archived: boolean;
  created_at: string;
  /** Set when the email belongs to another Paisa user; links both sides. */
  linked_user_id: string | null;
}

export interface TransactionShare {
  person_id: string;
  share_amount: number;
  settled_at: string | null;
}

export interface PersonSpendSummary {
  person_id: string;
  expense_count: number;
  shared_total: number;
  share_total: number;
  outstanding: number;
  last_tagged_on: string | null;
  returned_total?: number;
  settled_total?: number;
}

export interface SharedExpenseEvent {
  id: string;
  kind: "return" | "settlement";
  amount: number;
  occurred_at: string;
  note: string | null;
}

export interface SharedExpenseForMe {
  share_id: string;
  owner_id: string;
  owner_name: string;
  title: string | null;
  occurred_on: string;
  total_amount: number;
  category_name: string | null;
  share_amount: number;
  settled_at: string | null;
  returned_amount?: number;
  settled_amount?: number;
  events?: SharedExpenseEvent[];
}

export type ActivityEntityType =
  | "transaction"
  | "category"
  | "account"
  | "profile"
  | "person";

export type ActivityLogStatus = "succeeded" | "failed" | "pending";

export interface ActivityLogRecord {
  id: string;
  action: string;
  entity_type: ActivityEntityType;
  entity_id: string | null;
  status: ActivityLogStatus;
  summary: string;
  details: Record<string, unknown>;
  created_at: string;
}
