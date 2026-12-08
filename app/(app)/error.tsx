"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function AppSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Could not load this view"
      message={
        error.message ||
        "We could not fetch your latest snapshot right now."
      }
      onRetry={reset}
    />
  );
}
