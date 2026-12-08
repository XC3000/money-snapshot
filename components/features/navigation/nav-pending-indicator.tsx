"use client";

import { useLinkStatus } from "next/link";
import { cn } from "@/lib/utils";

/**
 * Inline feedback for a nav link whose destination wasn't prefetched yet.
 * The current page stays visible; this pulses on the clicked item instead of
 * a full-page skeleton. Must render inside a `<Link>`.
 */
export function NavPendingIndicator({
  variant,
}: {
  variant: "sidebar" | "tab";
}) {
  const { pending } = useLinkStatus();

  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none rounded-full bg-gold transition-opacity duration-150 motion-safe:animate-pulse",
        variant === "sidebar"
          ? "ml-auto size-1.5"
          : "absolute top-1 left-1/2 h-0.5 w-6 -translate-x-1/2",
        pending ? "opacity-100 delay-100" : "opacity-0",
      )}
    />
  );
}
