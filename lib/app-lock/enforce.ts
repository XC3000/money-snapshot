import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  FRESH_SIGNIN_SECONDS,
  LOCK_STATE_COOKIE,
  LOCK_STATE_TTL_SECONDS,
  UNLOCK_COOKIE,
  isLockExemptPath,
  unlockTtlSeconds,
} from "./constants";
import {
  getAppLockSecret,
  isUnlockedFor,
  lastInteractiveSignIn,
  nowSeconds,
  signToken,
  verifyToken,
  type LockStateToken,
} from "./tokens";

let warnedMissingSecret = false;

const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

interface AppLockClaims {
  sub: string;
  session_id?: unknown;
  amr?: unknown;
}

function isDocumentRequest(request: NextRequest): boolean {
  if (request.method !== "GET") return false;
  if (request.headers.get("rsc") || request.nextUrl.searchParams.has("_rsc")) {
    return false;
  }
  const dest = request.headers.get("sec-fetch-dest");
  if (dest) return dest === "document";
  return (request.headers.get("accept") ?? "").includes("text/html");
}

function blockedResponse(request: NextRequest, carry: NextResponse): NextResponse {
  let res: NextResponse;
  if (isDocumentRequest(request)) {
    const lockUrl = request.nextUrl.clone();
    lockUrl.pathname = "/lock";
    lockUrl.search = "";
    const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
    if (next !== "/" && next !== "/lock") lockUrl.searchParams.set("next", next);
    res = NextResponse.redirect(lockUrl);
  } else if (request.method === "POST") {
    res = NextResponse.json({ error: "App is locked." }, { status: 423 });
  } else {
    res = new NextResponse(null, { status: 401 });
  }
  res.headers.set("x-paisa-locked", "1");
  res.headers.set("Cache-Control", "no-store");
  // Keep any refreshed Supabase session / lock-state cookies.
  for (const cookie of carry.cookies.getAll()) res.cookies.set(cookie);
  return res;
}

/**
 * Server-side app-lock gate, run by the proxy on every signed-in request
 * (documents, RSC payloads, prefetches and server actions alike).
 * Returns the response to send: `response` itself (possibly with refreshed
 * lock cookies) when allowed, or a redirect / 401 / 423 when locked.
 */
export async function enforceAppLock({
  request,
  supabase,
  claims,
  response,
}: {
  request: NextRequest;
  supabase: SupabaseClient;
  claims: AppLockClaims;
  response: NextResponse;
}): Promise<NextResponse> {
  const pathname = request.nextUrl.pathname;
  // Server actions can be POSTed to any path, so an exempt path never exempts
  // one: the lock screen talks to /api/app-lock/* route handlers instead.
  const isServerAction = request.headers.has("next-action");
  if (isLockExemptPath(pathname) && !isServerAction) return response;

  const secret = getAppLockSecret();
  if (!secret) {
    // Without the signing key nothing can be unlocked, so enforcing would lock
    // users out for good. Skip (Profile shows a "not configured" warning).
    if (!warnedMissingSecret) {
      warnedMissingSecret = true;
      console.error("[app-lock] APP_LOCK_SECRET is missing or shorter than 32 chars; lock not enforced.");
    }
    return response;
  }

  const uid = claims.sub;
  const sid = typeof claims.session_id === "string" ? claims.session_id : "";
  const now = nowSeconds();

  // 1. Lock settings: signed 5-minute cache, else one RPC.
  let state: LockStateToken | null = await verifyToken(
    request.cookies.get(LOCK_STATE_COOKIE)?.value,
    "state",
    secret,
    now,
  );
  if (!state || state.uid !== uid) {
    const { data, error } = await supabase.rpc("get_app_lock_status");
    if (error) {
      console.error("[app-lock] status lookup failed:", error.message);
      return response;
    }
    const row = (Array.isArray(data) ? data[0] : data) as
      | { enabled?: boolean; relock_after_seconds?: number }
      | undefined;
    state = {
      t: "state",
      uid,
      enabled: Boolean(row?.enabled),
      relock: row?.relock_after_seconds ?? 60,
      exp: now + LOCK_STATE_TTL_SECONDS,
    };
    response.cookies.set(LOCK_STATE_COOKIE, await signToken(state, secret), {
      ...cookieBase,
      maxAge: LOCK_STATE_TTL_SECONDS,
    });
  }

  if (!state.enabled) return response;

  // Locked pages must never come back from bfcache / disk cache.
  if (isDocumentRequest(request)) {
    response.headers.set("Cache-Control", "no-store");
  }

  const ttl = unlockTtlSeconds(state.relock);
  const unlock = await verifyToken(
    request.cookies.get(UNLOCK_COOKIE)?.value,
    "unlock",
    secret,
    now,
  );

  const issueUnlock = async () => {
    response.cookies.set(
      UNLOCK_COOKIE,
      await signToken({ t: "unlock", uid, sid, state: "unlocked", exp: now + ttl }, secret),
      { ...cookieBase, maxAge: ttl },
    );
  };

  // 2. Unlocked: slide the idle expiry forward (re-sign once half used).
  if (isUnlockedFor(unlock, uid, sid)) {
    if (unlock && unlock.exp - now < ttl / 2) await issueUnlock();
    return response;
  }

  // 3. A sign-in in the last few minutes counts as an unlock for its own
  //    session — unless this session was explicitly locked since then.
  const lockedThisSession = Boolean(
    unlock && unlock.state === "locked" && unlock.uid === uid && unlock.sid === sid,
  );
  const signedInAt = lastInteractiveSignIn(claims.amr);
  if (!lockedThisSession && signedInAt && now - signedInAt <= FRESH_SIGNIN_SECONDS) {
    await issueUnlock();
    return response;
  }

  return blockedResponse(request, response);
}
