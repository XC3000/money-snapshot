import type {
  ActivityLogRecord,
  TransactionKind,
} from "@/lib/types/finance";
import type { SaveTransactionInput } from "@/lib/validation/transactions";

/**
 * LocalStorage-backed retry & outbox helpers for optimistic transaction saves.
 *
 * When Safari/WebKit or mobile PWAs drop an in-flight Server Action POST with
 * `TypeError: Load failed` (or when the user goes offline right after saving),
 * we automatically retry with a stable `clientRequestId` (so Postgres never
 * inserts duplicates) and fall back to queuing the payload locally until the
 * user taps Retry or returns online.
 */

export const TRANSACTION_OUTBOX_STORAGE_KEY = "paisa.transactionOutbox.v1";
const MAX_OUTBOX_ENTRIES = 50;
const DEFAULT_RETRY_DELAYS_MS = [400, 1200] as const;

export interface OutboxTransactionEntry {
  id: string;
  payload: SaveTransactionInput;
  label: string;
  isEdit: boolean;
  queuedAt: string;
  lastError?: string;
}

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Generate a UUID v4 for idempotent transaction inserts (works even on http:// LAN URLs). */
export function createClientRequestId(): string {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    if (typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
      return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
    }
  }
  // Fallback for non-crypto test environments
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function checkOnline(override?: boolean): boolean {
  if (typeof override === "boolean") return override;
  if (typeof navigator !== "undefined" && typeof navigator.onLine === "boolean") {
    return navigator.onLine;
  }
  return true;
}

/**
 * Returns true when `err` looks like a browser-level network/transport failure
 * (e.g., WebKit `TypeError: Load failed`, Chromium `TypeError: Failed to fetch`,
 * Firefox `TypeError: NetworkError...`, or offline status).
 */
export function isTransientTransportError(
  err: unknown,
  options?: { isOnline?: boolean },
): boolean {
  if (!checkOnline(options?.isOnline)) return true;
  if (!(err instanceof Error)) return false;

  const msg = err.message.trim().toLowerCase();
  if (!msg) return false;

  return (
    msg === "load failed" ||
    msg === "failed to fetch" ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("fetch failed")
  );
}

export interface RetryOptions {
  delaysMs?: readonly number[];
  isOnline?: () => boolean;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Retries `fn` on transient transport errors using short backoff delays.
 * Returns immediately when `fn` resolves (including `{ ok: false }` business
 * rejections) or throws a non-transport error.
 */
export async function retryOnTransportError<T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T> {
  const delays = options?.delaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  const isOnlineFn = options?.isOnline ?? (() => checkOnline());
  const sleep =
    options?.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const online = isOnlineFn();
      if (!online || attempt >= delays.length || !isTransientTransportError(err, { isOnline: online })) {
        throw err;
      }
      await sleep(delays[attempt]);
      attempt += 1;
    }
  }
}

function isValidEntry(value: unknown): value is OutboxTransactionEntry {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    v.id.length > 0 &&
    typeof v.label === "string" &&
    typeof v.isEdit === "boolean" &&
    typeof v.queuedAt === "string" &&
    Boolean(v.payload) &&
    typeof v.payload === "object"
  );
}

export function loadTransactionOutbox(
  storage: StorageLike | null = getDefaultStorage(),
): OutboxTransactionEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(TRANSACTION_OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEntry);
  } catch {
    return [];
  }
}

function writeOutbox(
  entries: OutboxTransactionEntry[],
  storage: StorageLike | null = getDefaultStorage(),
) {
  if (!storage) return;
  try {
    if (entries.length === 0) {
      storage.removeItem(TRANSACTION_OUTBOX_STORAGE_KEY);
    } else {
      storage.setItem(
        TRANSACTION_OUTBOX_STORAGE_KEY,
        JSON.stringify(entries.slice(-MAX_OUTBOX_ENTRIES)),
      );
    }
  } catch {
    // Ignore private-mode / quota errors gracefully
  }
}

export function upsertTransactionOutbox(
  entry: OutboxTransactionEntry,
  storage: StorageLike | null = getDefaultStorage(),
): OutboxTransactionEntry[] {
  const existing = loadTransactionOutbox(storage).filter((e) => e.id !== entry.id);
  const next = [...existing, entry].slice(-MAX_OUTBOX_ENTRIES);
  writeOutbox(next, storage);
  return next;
}

export function removeTransactionOutbox(
  id: string,
  storage: StorageLike | null = getDefaultStorage(),
): OutboxTransactionEntry[] {
  const next = loadTransactionOutbox(storage).filter((e) => e.id !== id);
  writeOutbox(next, storage);
  return next;
}

export type ActivityRetryPlan =
  | {
      mode: "direct";
      payload: SaveTransactionInput;
      label: string;
      outboxId?: string;
    }
  | {
      mode: "prefill";
      kind: TransactionKind;
      amount: number;
      occurredOn?: string;
      title?: string;
    };

function extractTitleFromSummary(summary: string): string | undefined {
  const sepIndex = summary.indexOf(" · ");
  if (sepIndex === -1) return undefined;
  const tail = summary.slice(sepIndex + 3).trim();
  return tail || undefined;
}

function formatSummaryLabel(summary: string): string {
  return summary.replace(/^Failed to (?:add|update|tag people on)\s+/i, "").trim();
}

function isBasicSavePayload(value: unknown): value is SaveTransactionInput {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    (v.kind === "income" || v.kind === "expense" || v.kind === "transfer") &&
    typeof v.amount === "number" &&
    Number.isFinite(v.amount) &&
    v.amount > 0 &&
    typeof v.occurredOn === "string" &&
    typeof v.accountId === "string"
  );
}

/**
 * Determines how a failed transaction entry in `activity_logs` can be retried:
 * - `"direct"` when a full validated payload is stored in `details.retry_payload`
 *   or matched in the local outbox by `client_request_id`.
 * - `"prefill"` for legacy failed-add entries (`entity_id === null`) that only
 *   recorded `amount`, `kind`, `occurred_on`, and `summary`.
 */
export function resolveActivityRetryPlan(
  entry: Pick<ActivityLogRecord, "status" | "entity_type" | "entity_id" | "summary" | "details">,
  outboxEntries: OutboxTransactionEntry[] = [],
  parsePayload: (raw: unknown) => SaveTransactionInput | null = (raw) =>
    isBasicSavePayload(raw) ? raw : null,
): ActivityRetryPlan | null {
  if (entry.status !== "failed" || entry.entity_type !== "transaction") {
    return null;
  }

  const details = entry.details ?? {};
  const clientRequestId =
    typeof details.client_request_id === "string" && details.client_request_id
      ? details.client_request_id
      : undefined;

  if (clientRequestId) {
    const queued = outboxEntries.find((item) => item.id === clientRequestId);
    if (queued) {
      return {
        mode: "direct",
        payload: queued.payload,
        label: queued.label,
        outboxId: queued.id,
      };
    }
  }

  if (details.retry_payload) {
    const parsed = parsePayload(details.retry_payload);
    if (parsed) {
      return {
        mode: "direct",
        payload: parsed,
        label: formatSummaryLabel(entry.summary) || "transaction",
        outboxId: parsed.clientRequestId ?? parsed.id,
      };
    }
  }

  // Legacy failed updates without retry_payload cannot safely reconstruct diffs.
  if (entry.entity_id) return null;

  const rawAmount =
    typeof details.amount === "number" ? details.amount : Number(details.amount);
  if (!Number.isFinite(rawAmount) || rawAmount <= 0) return null;

  const kind: TransactionKind =
    details.kind === "income" || details.kind === "transfer" || details.kind === "expense"
      ? details.kind
      : /\bincome\b/i.test(entry.summary)
        ? "income"
        : /\btransfer\b/i.test(entry.summary)
          ? "transfer"
          : "expense";

  const occurredOn =
    typeof details.occurred_on === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(details.occurred_on)
      ? details.occurred_on
      : undefined;

  const title =
    typeof details.title === "string" && details.title.trim()
      ? details.title.trim()
      : extractTitleFromSummary(entry.summary);

  return {
    mode: "prefill",
    kind,
    amount: rawAmount,
    occurredOn,
    title,
  };
}

/**
 * Returns true if a failed audit entry has already been retried and saved
 * (either in this session or matched by `client_request_id` on a succeeded entry).
 */
export function isActivityEntryRetried(
  entry: Pick<ActivityLogRecord, "id" | "status" | "details">,
  allLogs: ReadonlyArray<Pick<ActivityLogRecord, "status" | "details">>,
  localRetriedIds?: ReadonlySet<string>,
): boolean {
  if (entry.status !== "failed") return false;
  if (localRetriedIds?.has(entry.id)) return true;

  const clientRequestId =
    typeof entry.details?.client_request_id === "string" &&
    entry.details.client_request_id
      ? entry.details.client_request_id
      : null;

  if (!clientRequestId) return false;

  return allLogs.some(
    (other) =>
      other.status === "succeeded" &&
      other.details?.client_request_id === clientRequestId,
  );
}

export function clearTransactionOutbox(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(TRANSACTION_OUTBOX_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
