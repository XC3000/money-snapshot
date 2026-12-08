"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/**
 * Displays a compact status banner whenever the browser is offline.
 */
export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const syncStatus = () => setIsOffline(!navigator.onLine);
    syncStatus();
    window.addEventListener("online", syncStatus);
    window.addEventListener("offline", syncStatus);
    return () => {
      window.removeEventListener("online", syncStatus);
      window.removeEventListener("offline", syncStatus);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-line bg-surface-2 px-4 py-2 text-center text-xs text-ink"
    >
      <span className="inline-flex items-center gap-1.5">
        <WifiOff className="size-3.5 text-warn" aria-hidden="true" />
        You are offline. Changes will wait until your connection returns.
      </span>
    </div>
  );
}
