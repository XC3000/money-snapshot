"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function AuthSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Authentication error"
      message={error.message || "Could not load the authentication screen."}
      onRetry={reset}
    />
  );
}
