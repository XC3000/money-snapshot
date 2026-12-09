"use client";

import { Lock } from "lucide-react";
import { useEffect, useRef } from "react";

const HIDDEN_AT_KEY = "paisa:hidden-at";

function sendLockBeacon() {
  try {
    if (navigator.sendBeacon?.("/api/app-lock/lock")) return;
  } catch {
    // fall through to fetch
  }
  void fetch("/api/app-lock/lock", { method: "POST", keepalive: true }).catch(() => {});
}

function goToLock() {
  const next = `${window.location.pathname}${window.location.search}`;
  // A full load (not router.push) also drops the client router cache, so no
  // prefetched page can be shown without the server re-checking the lock.
  window.location.replace(`/lock?next=${encodeURIComponent(next)}`);
}

/**
 * Client half of the app lock (the proxy is the real gate):
 * - covers the app while hidden so app-switcher snapshots don't show money,
 * - relocks after the chosen delay away (iOS "Require Passcode" style),
 * - reloads pages restored from the back/forward cache.
 */
export function LockGuard({
  enabled,
  relockSeconds,
}: {
  enabled: boolean;
  relockSeconds: number;
}) {
  const shieldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const shield = shieldRef.current;
    const setShield = (on: boolean) => {
      if (shield) shield.style.display = on ? "flex" : "none";
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        setShield(true);
        sessionStorage.setItem(HIDDEN_AT_KEY, String(Date.now()));
        if (relockSeconds === 0) sendLockBeacon();
        return;
      }
      const hiddenAt = Number(sessionStorage.getItem(HIDDEN_AT_KEY) ?? 0);
      sessionStorage.removeItem(HIDDEN_AT_KEY);
      const away = hiddenAt ? Date.now() - hiddenAt : 0;
      if (relockSeconds === 0 || away >= relockSeconds * 1000) {
        // Wait for the server to record the lock before loading /lock, or the
        // lock page could see a still-valid unlock and bounce straight back.
        void fetch("/api/app-lock/lock", { method: "POST", keepalive: true })
          .catch(() => {})
          .finally(goToLock);
        return;
      }
      setShield(false);
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [enabled, relockSeconds]);

  if (!enabled) return null;

  return (
    <div
      ref={shieldRef}
      aria-hidden="true"
      style={{ display: "none" }}
      className="fixed inset-0 z-[200] flex-col items-center justify-center gap-3 bg-background"
    >
      <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
        <Lock className="size-6" />
      </span>
      <span className="font-heading text-lg font-semibold">Paisa</span>
    </div>
  );
}
