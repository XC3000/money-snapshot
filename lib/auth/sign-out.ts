"use client";

import { TRANSACTION_OUTBOX_STORAGE_KEY } from "@/lib/quick-add/outbox";

/** Device-local keys that hold the signed-in user's data (payees, accounts, SMS text). */
const LOCAL_KEYS = [
  "paisa.quickAdd.v1",
  "paisa_bank_import_hints_v1",
  TRANSACTION_OUTBOX_STORAGE_KEY,
];
/** Cache Storage bucket the service worker uses for shared bank SMS. */
const SHARE_CACHE = "paisa-share-target";

/**
 * Signs out on the server, wipes device-local user data, then does a full
 * page load of /login.
 *
 * A full load (not `router.push`) is required: with `cacheComponents`, Next
 * keeps recently visited routes mounted as hidden `<Activity>` trees, so a
 * client-side navigation would leave the previous user's dashboard in the DOM.
 *
 * Returns an error message if the server could not sign out; on success it
 * never resolves meaningfully because the page is replaced.
 */
export async function signOutAndReload(): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch("/auth/signout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    return "Could not reach the server. Check your connection and try again.";
  }
  if (!res.ok && !res.redirected) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return body?.error ?? "Could not sign out. Please try again.";
  }

  try {
    for (const key of LOCAL_KEYS) window.localStorage.removeItem(key);
    window.sessionStorage.clear();
  } catch {
    // Storage can be unavailable in private mode; nothing to clear then.
  }
  try {
    await caches?.delete(SHARE_CACHE);
  } catch {
    // Cache Storage unavailable (non-secure context); nothing to clear.
  }

  window.location.replace("/login?signedOut=1");
  return null;
}
