"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";

/** Background refresh cadence while the tab is visible. */
const INTERVAL_MS = 30_000;
/** Minimum gap between refreshes, so focus + visibilitychange only fire one. */
const MIN_GAP_MS = 15_000;

function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}

/**
 * Keeps the current page fresh without a loader: re-renders it from the server
 * in a transition (old UI stays until the new payload lands) when the tab
 * regains focus, comes back online, and every 30s while visible.
 * Skips while an editor or confirm is open, an optimistic write is in flight,
 * the user is typing, or the browser is offline.
 */
export function BackgroundRefresh() {
  const router = useRouter();
  const { isBusy, hasPendingWrites } = useQuickAdd();
  const [, startTransition] = useTransition();

  const lastRefreshRef = useRef(0);
  const guardsRef = useRef({ isBusy, hasPendingWrites });
  useEffect(() => {
    guardsRef.current = { isBusy, hasPendingWrites };
  }, [isBusy, hasPendingWrites]);

  useEffect(() => {
    lastRefreshRef.current = Date.now();

    const tryRefresh = () => {
      if (document.visibilityState !== "visible") return;
      if (!navigator.onLine) return;
      const { isBusy: busy, hasPendingWrites: pending } = guardsRef.current;
      if (busy || pending() || isTyping()) return;

      const now = Date.now();
      if (now - lastRefreshRef.current < MIN_GAP_MS) return;
      lastRefreshRef.current = now;

      startTransition(() => {
        router.refresh();
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") tryRefresh();
    };

    const interval = window.setInterval(tryRefresh, INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", tryRefresh);
    window.addEventListener("online", tryRefresh);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", tryRefresh);
      window.removeEventListener("online", tryRefresh);
    };
  }, [router]);

  return null;
}
