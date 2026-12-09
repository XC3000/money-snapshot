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
        "pointer-events-none rounded-full bg-primary transition-opacity duration-150",
        variant === "sidebar"
          ? "ml-auto size-1.5"
          : "absolute top-1 left-1/2 h-0.5 w-6 -translate-x-1/2",
        // animate-pulse animates opacity, so only apply it while pending.
        pending ? "opacity-100 delay-100 motion-safe:animate-pulse" : "opacity-0",
      )}
    />
  );
}
