"use client";

import Link from "next/link";
import { ErrorState } from "@/components/ui/error-state";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en-IN">
      <body className="flex min-h-screen items-center justify-center bg-background p-6 font-sans text-foreground">
        <div className="flex w-full max-w-md flex-col gap-4">
          <ErrorState
            title="Paisa hit an unexpected error"
            message={error.message || "Please try reloading the page."}
            onRetry={reset}
          />
          <Link
            href="/dashboard"
            className="text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Go to Dashboard
          </Link>
        </div>
      </body>
    </html>
  );
}
