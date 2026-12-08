import { cacheLife } from "next/cache";

/**
 * "Now" for Server Components, captured in a private cache so date-dependent
 * pages (dashboard, month, transactions) can still be fully prefetched.
 * At most a few minutes old on a prefetched page; the background refresh
 * replaces it with a fresh render.
 */
export async function getRequestNow(): Promise<number> {
  "use cache: private";
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
  return Date.now();
}
