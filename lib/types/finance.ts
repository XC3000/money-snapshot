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
}

export type ActivityEntityType =
  | "transaction"
  | "category"
  | "account"
  | "profile";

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
