"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function OfflineRetryButton() {
  return (
    <Button
      type="button"
      variant="gold"
      size="lg"
      onClick={() => window.location.reload()}
      className="h-11 px-5"
    >
      <RefreshCw className="size-4" aria-hidden="true" />
      Try again
    </Button>
  );
}
