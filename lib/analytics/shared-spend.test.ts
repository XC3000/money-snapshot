import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type {
  CategoryRecord,
  SharedExpenseForMe,
  TransactionRecord,
} from "@/lib/types/finance";
import type * as SharedSpendModule from "./shared-spend";

const require = createRequire(import.meta.url);
const { settledSharedToTransactions, mergeSettledSharedTransactions } = require(
  "./shared-spend.ts",
) as typeof SharedSpendModule;

const CATEGORIES: CategoryRecord[] = [
  {
    id: "cat-food",
    name: "Food & Dining",
    kind: "expense",
    icon: "utensils",
    color: "var(--chart-3)",
    is_default: true,
  },
  {
    id: "cat-income",
    name: "Food & Dining",
    kind: "income",
    icon: "briefcase",
    color: "var(--chart-1)",
    is_default: false,
  },
];

const SHARED_ROWS: SharedExpenseForMe[] = [
  {
    share_id: "s-settled",
    owner_id: "00000000-0000-0000-0000-000000000001",
    owner_name: "Richard",
    title: "Momo & drinks",
    occurred_on: "2026-12-10",
    total_amount: 300,
    category_name: "food & dining",
    share_amount: 230,
    settled_at: "2026-12-13T04:15:00",
  },
  {
    share_id: "s-unsettled",
    owner_id: "00000000-0000-0000-0000-000000000001",
    owner_name: "Richard",
    title: "Cab",
    occurred_on: "2026-12-12",
    total_amount: 400,
    category_name: "Transport",
    share_amount: 200,
    settled_at: null,
  },
];

describe("settledSharedToTransactions", () => {
  it("converts only settled shares into read-only expense transactions", () => {
    const result = settledSharedToTransactions(SHARED_ROWS, CATEGORIES);
    assert.equal(result.length, 1);

    const tx = result[0];
    assert.equal(tx.id, "shared-s-settled");
    assert.equal(tx.kind, "expense");
    assert.equal(tx.amount, 230);
    assert.equal(tx.occurred_on, "2026-12-13");
    assert.equal(tx.category_id, "cat-food");
    assert.equal(tx.title, "Momo & drinks");
    assert.equal(tx.shared_settlement?.owner_name, "Richard");
    assert.equal(tx.shared_settlement?.original_occurred_on, "2026-12-10");
    assert.equal(tx.shared_settlement?.original_total_amount, 300);
  });

  it("emits individual debits for partial settlements and excludes returned amounts", () => {
    const rows: SharedExpenseForMe[] = [
      {
        share_id: "s-partial",
        owner_id: "00000000-0000-0000-0000-000000000001",
        owner_name: "Richard",
        title: "Amazon order",
        occurred_on: "2026-12-10",
        total_amount: 1000,
        category_name: "Food & Dining",
        share_amount: 1000,
        returned_amount: 200,
        settled_amount: 500,
        settled_at: null,
        events: [
          {
            id: "ret-1",
            kind: "return",
            amount: 200,
            occurred_at: "2026-12-12T10:00:00",
            note: "Returned item",
          },
          {
            id: "set-1",
            kind: "settlement",
            amount: 500,
            occurred_at: "2026-12-14T15:30:00",
            note: "GPay",
          },
        ],
      },
    ];

    const result = settledSharedToTransactions(rows, CATEGORIES);
    assert.equal(result.length, 1);
    assert.equal(result[0].id, "shared-s-partial-set-1");
    assert.equal(result[0].amount, 500);
    assert.equal(result[0].occurred_on, "2026-12-14");
    assert.equal(result[0].shared_settlement?.note, "GPay");
  });
});

describe("mergeSettledSharedTransactions", () => {
  const settled = settledSharedToTransactions(SHARED_ROWS, CATEGORIES);
  const owned: TransactionRecord[] = [
    {
      id: "tx-1",
      account_id: "acc-1",
      category_id: "cat-food",
      kind: "expense",
      amount: 100,
      occurred_on: "2026-12-11",
      title: "Coffee",
      description: null,
      transfer_account_id: null,
      created_at: "2026-12-11T10:00:00Z",
    },
  ];

  it("merges settled shared expenses newest-first and respects date/query filters", () => {
    const merged = mergeSettledSharedTransactions(owned, settled, {
      fromIso: "2026-12-01",
      toIso: "2026-12-31",
    });
    assert.equal(merged.length, 2);
    assert.equal(merged[0].id, "shared-s-settled");

    const byOwner = mergeSettledSharedTransactions(owned, settled, {
      query: "richard",
    });
    assert.equal(byOwner.length, 2);

    const byAccount = mergeSettledSharedTransactions(owned, settled, {
      accountId: "acc-1",
    });
    assert.equal(byAccount.length, 1);
  });
});
