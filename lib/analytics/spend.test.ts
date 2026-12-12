import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type * as SpendModule from "./spend";

const require = createRequire(import.meta.url);
const { getSpendAmount, settledShareTotal } = require(
  "./spend.ts",
) as typeof SpendModule;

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
});
