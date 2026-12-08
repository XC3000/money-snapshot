import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

type CookieStore = Awaited<ReturnType<typeof cookies>>;

/**
 * Builds a Supabase server client over an already-read cookie store.
 * Shared by `createClient()` and the private-cached session reader in
 * `auth-context.ts` (which must not call `io()`, or prefetches stop there).
 */
export function createClientFromCookies(cookieStore: CookieStore) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // The `setAll` method was called from a Server Component or a
            // cached scope. Safe to ignore: the proxy refreshes sessions.
          }
        },
      },
    },
  );
}

/**
 * Especially important if using Fluid compute: Don't put this client in a
 * global variable. Always create a new client within each function when using
 * it.
 *
 * For Server Actions / route handlers. Server Components that only need the
 * session should use `requireAuthSession()` instead, which is prefetchable.
 */
export async function createClient() {
  // Exclude Supabase auth/session Date.now() checks from prerendering
  await io();
  return createClientFromCookies(await cookies());
}
