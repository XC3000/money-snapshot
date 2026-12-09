"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: ReactNode;
  title?: string;
  message: string;
  ctaLabel: string;
  onAction: () => void;
  className?: string;
}

export function EmptyState({
  icon,
  title = "Nothing here yet",
  message,
  ctaLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center",
        className,
      )}
    >
      {icon ? (
        <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          {icon}
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <p className="font-heading text-base font-semibold text-foreground">
          {title}
        </p>
        <p className="max-w-xs text-sm leading-relaxed text-muted-foreground text-pretty">
          {message}
        </p>
      </div>
      <button
        type="button"
        onClick={onAction}
        className="press mt-1 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm hover:brightness-105 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {ctaLabel}
      </button>
    </div>
  );
}
