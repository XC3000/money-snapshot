"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";

/**
 * How long the tab must have been hidden (or offline) before coming back
 * triggers a refresh. Quick tab switches do not re-render anything.
 */
const STALE_AFTER_MS = 60_000;

function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}

/**
 * Re-renders the current page from the server, in a transition (old UI stays
 * until the new payload lands), when the user returns to a tab that has been
 * hidden for a while, or when the browser comes back online.
 *
 * There is deliberately no polling interval: `router.refresh()` re-renders the
 * route on the server and re-prefetches linked routes, so a timer turned every
 * idle tab into a steady stream of server renders. Writes made in this tab
 * already refresh the page themselves.
 *
 * Skips while an editor or confirm is open, an optimistic write is in flight,
 * the user is typing, or the browser is offline.
 *
 * Also reloads the page if the browser restores it from the back/forward
 * cache, so pressing Back after signing out never shows a frozen copy of the
 * previous session's data.
 */
export function BackgroundRefresh() {
  const router = useRouter();
  const { isBusy, hasPendingWrites } = useQuickAdd();
  const [, startTransition] = useTransition();

  const guardsRef = useRef({ isBusy, hasPendingWrites });
  useEffect(() => {
    guardsRef.current = { isBusy, hasPendingWrites };
  }, [isBusy, hasPendingWrites]);

  useEffect(() => {
    /** When the tab was hidden or went offline; null while visible and online. */
    let awaySince: number | null = null;

    const markAway = () => {
      if (awaySince === null) awaySince = Date.now();
    };

    const refreshIfStale = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (awaySince === null) return;
      const awayFor = Date.now() - awaySince;
      awaySince = null;
      if (awayFor < STALE_AFTER_MS) return;

      const { isBusy: busy, hasPendingWrites: pending } = guardsRef.current;
      if (busy || pending() || isTyping()) return;

      startTransition(() => {
        router.refresh();
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") markAway();
      else refreshIfStale();
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("offline", markAway);
    window.addEventListener("online", refreshIfStale);
    window.addEventListener("pageshow", onPageShow);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("offline", markAway);
      window.removeEventListener("online", refreshIfStale);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [router]);

  return null;
}
