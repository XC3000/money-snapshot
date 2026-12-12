import Link from "next/link";
import { WifiOff } from "lucide-react";
import { OfflineRetryButton } from "@/components/pwa/offline-retry-button";

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 py-12 text-foreground">
      <div className="flex w-full max-w-md flex-col items-center gap-6 rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="flex items-center gap-2.5">
          <span
            className="flex size-10 items-center justify-center rounded-xl bg-primary font-heading text-xl font-bold text-primary-foreground"
            aria-hidden="true"
          >
            ₹
          </span>
          <span className="font-heading text-xl font-semibold tracking-tight">
            Paisa
          </span>
        </div>

        <span className="flex size-14 items-center justify-center rounded-2xl bg-gold/20 text-gold-foreground dark:text-gold">
          <WifiOff className="size-7" aria-hidden="true" />
        </span>

        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            You&apos;re offline
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Paisa needs an internet connection to load your synced accounts and
            transactions. Reconnect and try again.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <OfflineRetryButton />
          <Link
            href="/dashboard"
            className="press inline-flex h-11 items-center justify-center rounded-xl border border-border bg-background px-5 text-sm font-medium text-foreground hover:bg-muted dark:border-input dark:bg-input/30 dark:hover:bg-input/50"
          >
            Open dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
