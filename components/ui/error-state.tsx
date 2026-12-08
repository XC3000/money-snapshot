"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

/**
 * Inline error card with a plain-language message and "Try again" action.
 */
export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  retryLabel = "Try again",
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "raised flex flex-col items-start gap-3 rounded-[var(--radius-card)] p-6",
        className,
      )}
    >
      <div className="flex items-center gap-2.5 text-ink">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-3 text-warn">
          <AlertTriangle className="size-4" aria-hidden="true" />
        </span>
        <h2 className="text-[17px] leading-6 font-medium">{title}</h2>
      </div>
      <p className="text-[15px] leading-[22px] text-ink-2">{message}</p>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
