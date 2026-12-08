import { cache } from "react";
import { cacheLife } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClientFromCookies } from "./server";

export interface AuthenticatedSession {
  userId: string;
  email: string | null;
  accessToken: string;
}

/**
 * Reads + locally verifies the session (`getClaims()` JWT check, then the
 * cookie `getSession()`).
 *
 * `"use cache: private"` lets this run during runtime prefetches: it may read
 * cookies and `Date.now()`, is never stored on the server across production
 * requests, and lets the client router keep the rendered page for `stale`
 * seconds. Without it, `io()` would suspend every prefetch at the page's
 * skeleton and each navigation would wait on the server.
 */
async function readSessionPrivate(): Promise<AuthenticatedSession | null> {
  "use cache: private";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });

  const supabase = createClientFromCookies(await cookies());
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) {
    return null;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return null;
  }

  const emailClaim =
    typeof claimsData.claims.email === "string"
      ? claimsData.claims.email
      : (session.user?.email ?? null);

  return {
    userId,
    email: emailClaim,
    accessToken: session.access_token,
  };
}

/** Deduplicated per-request auth helper for Server Components. */
export const getOptionalAuthSession = cache(readSessionPrivate);

export async function requireAuthSession(): Promise<AuthenticatedSession> {
  const session = await getOptionalAuthSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}
