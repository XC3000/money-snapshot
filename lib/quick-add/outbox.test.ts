import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type * as OutboxModule from "./outbox";

const require = createRequire(import.meta.url);
const {
  createClientRequestId,
  isTransientTransportError,
  retryOnTransportError,
  loadTransactionOutbox,
  upsertTransactionOutbox,
  removeTransactionOutbox,
  clearTransactionOutbox,
  TRANSACTION_OUTBOX_STORAGE_KEY,
} = require("./outbox.ts") as typeof OutboxModule;

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe("createClientRequestId", () => {
  it("generates distinct valid UUID v4 values", () => {
    const a = createClientRequestId();
    const b = createClientRequestId();
    const uuidRe =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    assert.match(a, uuidRe);
    assert.match(b, uuidRe);
    assert.notEqual(a, b);
  });
});

describe("isTransientTransportError", () => {
  it("recognizes Safari Load failed, Chrome Failed to fetch, and Firefox NetworkError", () => {
    assert.equal(isTransientTransportError(new TypeError("Load failed"), { isOnline: true }), true);
    assert.equal(isTransientTransportError(new TypeError("Failed to fetch"), { isOnline: true }), true);
    assert.equal(
      isTransientTransportError(
        new TypeError("NetworkError when attempting to fetch resource."),
        { isOnline: true },
      ),
      true,
    );
  });

  it("treats offline state as transient transport error", () => {
    assert.equal(isTransientTransportError(new Error("anything"), { isOnline: false }), true);
  });

  it("does not treat application/validation errors as transport errors", () => {
    assert.equal(
      isTransientTransportError(new Error("Server error while saving (ref 1234)."), {
        isOnline: true,
      }),
      false,
    );
    assert.equal(isTransientTransportError("string failure", { isOnline: true }), false);
  });
});

describe("retryOnTransportError", () => {
  it("retries transient transport errors and succeeds when a later attempt resolves", async () => {
    let calls = 0;
    const sleeps: number[] = [];

    const result = await retryOnTransportError(
      async () => {
        calls += 1;
        if (calls < 3) {
          throw new TypeError("Load failed");
        }
        return { ok: true, id: "tx-1" };
      },
      {
        delaysMs: [10, 20],
        isOnline: () => true,
        sleep: async (ms) => {
          sleeps.push(ms);
        },
      },
    );

    assert.deepEqual(result, { ok: true, id: "tx-1" });
    assert.equal(calls, 3);
    assert.deepEqual(sleeps, [10, 20]);
  });

  it("does not retry when the action returns a normal { ok: false } response", async () => {
    let calls = 0;
    const result = await retryOnTransportError(
      async () => {
        calls += 1;
        return { ok: false, error: "Category not found." };
      },
      {
        delaysMs: [10, 20],
        isOnline: () => true,
        sleep: async () => {
          throw new Error("should not sleep");
        },
      },
    );

    assert.deepEqual(result, { ok: false, error: "Category not found." });
    assert.equal(calls, 1);
  });

  it("bails immediately without burning retries when offline", async () => {
    let calls = 0;
    await assert.rejects(
      retryOnTransportError(
        async () => {
          calls += 1;
          throw new TypeError("Load failed");
        },
        {
          delaysMs: [10, 20],
          isOnline: () => false,
          sleep: async () => {
            throw new Error("should not sleep while offline");
          },
        },
      ),
      /Load failed/,
    );
    assert.equal(calls, 1);
  });
});

describe("transaction outbox storage", () => {
  it("upserts, deduplicates by id, removes, and clears entries", () => {
    const storage = createMemoryStorage();
    const basePayload = {
      clientRequestId: "11111111-1111-4111-8111-111111111111",
      kind: "expense" as const,
      amount: 370,
      occurredOn: "2026-12-14",
      accountId: "22222222-2222-4222-8222-222222222222",
      title: "fever medicine",
    };

    upsertTransactionOutbox(
      {
        id: basePayload.clientRequestId,
        payload: basePayload,
        label: "₹370.00 · fever medicine",
        isEdit: false,
        queuedAt: "2026-12-15T12:25:14.000Z",
        lastError: "Load failed",
      },
      storage,
    );

    upsertTransactionOutbox(
      {
        id: basePayload.clientRequestId,
        payload: basePayload,
        label: "₹370.00 · fever medicine",
        isEdit: false,
        queuedAt: "2026-12-15T12:25:15.000Z",
        lastError: "Still offline",
      },
      storage,
    );

    const loaded = loadTransactionOutbox(storage);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0]?.lastError, "Still offline");

    removeTransactionOutbox(basePayload.clientRequestId, storage);
    assert.deepEqual(loadTransactionOutbox(storage), []);
    assert.equal(storage.getItem(TRANSACTION_OUTBOX_STORAGE_KEY), null);

    upsertTransactionOutbox(
      {
        id: basePayload.clientRequestId,
        payload: basePayload,
        label: "₹370.00 · fever medicine",
        isEdit: false,
        queuedAt: "2026-12-15T12:25:15.000Z",
      },
      storage,
    );
    clearTransactionOutbox(storage);
    assert.deepEqual(loadTransactionOutbox(storage), []);
  });

  it("ignores corrupt storage data gracefully", () => {
    const storage = createMemoryStorage();
    storage.setItem(TRANSACTION_OUTBOX_STORAGE_KEY, "{not valid json");
    assert.deepEqual(loadTransactionOutbox(storage), []);
  });
});
