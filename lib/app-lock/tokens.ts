/**
 * Signed, tamper-proof cookie tokens for the app lock (HMAC-SHA256 via Web
 * Crypto, so the same code runs in the proxy and in Node server actions).
 *
 * Format: base64url(JSON payload) + "." + base64url(HMAC(payload)).
 */

export interface UnlockToken {
  t: "unlock";
  uid: string;
  /** Supabase `session_id` claim: an unlock never carries over to a new session. */
  sid: string;
  /** "locked" markers stop a fresh sign-in from auto-unlocking after a manual lock. */
  state: "unlocked" | "locked";
  /** Expiry, unix seconds. */
  exp: number;
}

export interface LockStateToken {
  t: "state";
  uid: string;
  enabled: boolean;
  relock: number;
  exp: number;
}

export interface ChallengeToken {
  t: "challenge";
  uid: string;
  purpose: "register" | "auth";
  challenge: string;
  exp: number;
}

export type AppLockToken = UnlockToken | LockStateToken | ChallengeToken;

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const keyCache = new Map<string, Promise<CryptoKey>>();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const out = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function getKey(secret: string): Promise<CryptoKey> {
  let key = keyCache.get(secret);
  if (!key) {
    key = crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"],
    );
    keyCache.set(secret, key);
  }
  return key;
}

export const MIN_SECRET_LENGTH = 32;

/** The signing secret, or null when missing/too short (callers fail closed). */
export function getAppLockSecret(): string | null {
  const secret = process.env.APP_LOCK_SECRET;
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

export async function signToken(payload: AppLockToken, secret: string): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await getKey(secret), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

/**
 * Verifies signature (constant-time via `crypto.subtle.verify`), type and
 * expiry. Returns null for anything malformed, forged or expired.
 */
export async function verifyToken<T extends AppLockToken["t"]>(
  token: string | undefined | null,
  type: T,
  secret: string,
  now: number = nowSeconds(),
): Promise<Extract<AppLockToken, { t: T }> | null> {
  if (!token) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const sigBytes = fromBase64Url(sig);
  const bodyBytes = fromBase64Url(body);
  if (!sigBytes || !bodyBytes) return null;

  const valid = await crypto.subtle.verify(
    "HMAC",
    await getKey(secret),
    sigBytes,
    encoder.encode(body),
  );
  if (!valid) return null;

  try {
    const payload = JSON.parse(decoder.decode(bodyBytes)) as AppLockToken;
    if (payload.t !== type) return null;
    if (typeof payload.exp !== "number" || payload.exp <= now) return null;
    if (typeof payload.uid !== "string" || !payload.uid) return null;
    return payload as Extract<AppLockToken, { t: T }>;
  } catch {
    return null;
  }
}

/** Unlock token is valid for this exact user + session and says "unlocked". */
export function isUnlockedFor(
  token: UnlockToken | null,
  uid: string,
  sid: string,
): boolean {
  return Boolean(token && token.state === "unlocked" && token.uid === uid && token.sid === sid);
}

/**
 * Most recent interactive sign-in time (unix seconds) from the JWT `amr`
 * claim, ignoring token refreshes. Null when unknown.
 */
export function lastInteractiveSignIn(amr: unknown): number | null {
  if (!Array.isArray(amr)) return null;
  let latest: number | null = null;
  for (const entry of amr) {
    if (!entry || typeof entry !== "object") continue;
    const { method, timestamp } = entry as { method?: unknown; timestamp?: unknown };
    if (method === "token_refresh" || method === "anonymous") continue;
    if (typeof timestamp === "number" && (latest === null || timestamp > latest)) {
      latest = timestamp;
    }
  }
  return latest;
}
