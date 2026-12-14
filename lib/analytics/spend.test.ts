import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type * as SpendModule from "./spend";

const require = createRequire(import.meta.url);
const {
  getPersonShareBreakdown,
  getSpendAmount,
  returnedTotal,
  settledShareTotal,
} = require("./spend.ts") as typeof SpendModule;

const SETTLED = "2026-12-12T21:39:26.185Z";

describe("getSpendAmount", () => {
  it("counts the full amount when shares are unsettled", () => {
    const tx = {
      kind: "expense" as const,
      amount: 1000,
      shares: [{ person_id: "a", share_amount: 400, settled_at: null }],
    };
    assert.equal(getSpendAmount(tx), 1000);
    assert.equal(settledShareTotal(tx), 0);
  });

  it("deducts only settled shares", () => {
    const tx = {
      kind: "expense" as const,
      amount: 300,
      shares: [
        { person_id: "a", share_amount: 230, settled_at: SETTLED },
        { person_id: "b", share_amount: 50, settled_at: null },
      ],
    };
    assert.equal(settledShareTotal(tx), 230);
    assert.equal(getSpendAmount(tx), 70);
  });

  it("returns 0 when fully reimbursed and never goes negative", () => {
    assert.equal(
      getSpendAmount({
        kind: "expense",
        amount: 100,
        shares: [{ person_id: "a", share_amount: 100, settled_at: SETTLED }],
      }),
      0,
    );
    assert.equal(
      getSpendAmount({
        kind: "expense",
        amount: 100,
        shares: [{ person_id: "a", share_amount: 150, settled_at: SETTLED }],
      }),
      0,
    );
  });

  it("handles paise without float drift", () => {
    assert.equal(
      getSpendAmount({
        kind: "expense",
        amount: 100.1,
        shares: [{ person_id: "a", share_amount: 33.37, settled_at: SETTLED }],
      }),
      66.73,
    );
  });

  it("leaves income and transfers unchanged", () => {
    const shares = [{ person_id: "a", share_amount: 10, settled_at: SETTLED }];
    assert.equal(getSpendAmount({ kind: "income", amount: 500, shares }), 500);
    assert.equal(getSpendAmount({ kind: "transfer", amount: 500, shares }), 500);
    assert.equal(getSpendAmount({ kind: "expense", amount: 500 }), 500);
  });

  it("deducts returns and partial settlements from net spend", () => {
    const tx = {
      kind: "expense" as const,
      amount: 1000,
      shares: [{ person_id: "mom", share_amount: 1000, settled_at: null }],
      returns: [
        {
          id: "ret-1",
          account_id: "acc-1",
          amount: 200,
          occurred_at: "2026-12-12T10:15:00Z",
          note: "Returned kurta",
          allocations: [{ person_id: "mom", amount: 200 }],
        },
      ],
      settlements: [
        {
          id: "set-1",
          person_id: "mom",
          amount: 500,
          settled_at: "2026-12-13T12:00:00Z",
          note: "GPay",
        },
      ],
    };

    assert.equal(returnedTotal(tx), 200);
    assert.equal(settledShareTotal(tx), 500);
    assert.equal(getSpendAmount(tx), 300);

    const breakdown = getPersonShareBreakdown(tx, "mom");
    assert.deepEqual(breakdown, {
      originalShare: 1000,
      returned: 200,
      netShare: 800,
      settled: 500,
      remaining: 300,
    });
  });

  it("handles owner-only returns separately from tagged shares and post-settlement returns", () => {
    const tx = {
      kind: "expense" as const,
      amount: 1000,
      shares: [{ person_id: "mom", share_amount: 600, settled_at: SETTLED }],
      returns: [
        {
          id: "ret-self",
          account_id: "acc-1",
          amount: 200,
          occurred_at: "2026-12-12T10:15:00Z",
          note: "My own item",
          allocations: [],
        },
        {
          id: "ret-mom",
          account_id: "acc-1",
          amount: 100,
          occurred_at: "2026-12-13T10:15:00Z",
          note: "Mom item after full settle",
          allocations: [{ person_id: "mom", amount: 100 }],
        },
      ],
      settlements: [
        {
          id: "set-1",
          person_id: "mom",
          amount: 600,
          settled_at: SETTLED,
          note: null,
        },
      ],
    };

    // Order 1000 - 300 returns - 600 paid = 100 net spend
    assert.equal(returnedTotal(tx), 300);
    assert.equal(getSpendAmount(tx), 100);

    // Mom paid 600, net share is 500 (600 - 100) => -100 (refund owed back)
    const breakdown = getPersonShareBreakdown(tx, "mom");
    assert.deepEqual(breakdown, {
      originalShare: 600,
      returned: 100,
      netShare: 500,
      settled: 600,
      remaining: -100,
    });
  });
});
