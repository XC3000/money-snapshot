import { cookies, headers } from "next/headers";
import {
  CHALLENGE_COOKIE,
  CHALLENGE_TTL_SECONDS,
  LOCKED_MARKER_TTL_SECONDS,
  LOCK_STATE_COOKIE,
  LOCK_STATE_TTL_SECONDS,
  UNLOCK_COOKIE,
  unlockTtlSeconds,
} from "./constants";
import { getAppLockSecret, nowSeconds, signToken, verifyToken } from "./tokens";

const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

function requireSecret(): string {
  const secret = getAppLockSecret();
  if (!secret) {
    throw new Error("APP_LOCK_SECRET is missing or shorter than 32 characters.");
  }
  return secret;
}

export async function setUnlockedCookie(uid: string, sid: string, relock: number) {
  const ttl = unlockTtlSeconds(relock);
  const token = await signToken(
    { t: "unlock", uid, sid, state: "unlocked", exp: nowSeconds() + ttl },
    requireSecret(),
  );
  (await cookies()).set(UNLOCK_COOKIE, token, { ...cookieBase, maxAge: ttl });
}

/** Locks this session; the marker also stops fresh-sign-in auto-unlock. */
export async function setLockedCookie(uid: string, sid: string) {
  const secret = getAppLockSecret();
  const store = await cookies();
  if (!secret) {
    store.delete(UNLOCK_COOKIE);
    return;
  }
  const token = await signToken(
    { t: "unlock", uid, sid, state: "locked", exp: nowSeconds() + LOCKED_MARKER_TTL_SECONDS },
    secret,
  );
  store.set(UNLOCK_COOKIE, token, { ...cookieBase, maxAge: LOCKED_MARKER_TTL_SECONDS });
}

export async function setLockStateCookie(uid: string, enabled: boolean, relock: number) {
  const secret = getAppLockSecret();
  if (!secret) return;
  const token = await signToken(
    { t: "state", uid, enabled, relock, exp: nowSeconds() + LOCK_STATE_TTL_SECONDS },
    secret,
  );
  (await cookies()).set(LOCK_STATE_COOKIE, token, {
    ...cookieBase,
    maxAge: LOCK_STATE_TTL_SECONDS,
  });
}

export async function clearAppLockCookies() {
  const store = await cookies();
  store.delete(UNLOCK_COOKIE);
  store.delete(LOCK_STATE_COOKIE);
  store.delete(CHALLENGE_COOKIE);
}

export async function setChallengeCookie(
  uid: string,
  purpose: "register" | "auth",
  challenge: string,
) {
  const token = await signToken(
    { t: "challenge", uid, purpose, challenge, exp: nowSeconds() + CHALLENGE_TTL_SECONDS },
    requireSecret(),
  );
  (await cookies()).set(CHALLENGE_COOKIE, token, {
    ...cookieBase,
    maxAge: CHALLENGE_TTL_SECONDS,
  });
}

/** Reads and consumes the pending WebAuthn challenge (single use). */
export async function takeChallenge(
  uid: string,
  purpose: "register" | "auth",
): Promise<string | null> {
  const secret = getAppLockSecret();
  if (!secret) return null;
  const store = await cookies();
  const token = await verifyToken(store.get(CHALLENGE_COOKIE)?.value, "challenge", secret);
  store.delete(CHALLENGE_COOKIE);
  if (!token || token.uid !== uid || token.purpose !== purpose) return null;
  return token.challenge;
}

/** WebAuthn relying party for the current request host. */
export async function getRelyingParty(): Promise<{ rpID: string; origin: string }> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const hostname = host.split(":")[0];
  const proto =
    h.get("x-forwarded-proto") ??
    (hostname === "localhost" || hostname === "127.0.0.1" ? "http" : "https");
  return { rpID: hostname, origin: `${proto}://${host}` };
}
