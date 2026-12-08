import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function GlobalNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-5 py-10 text-ink">
      <Card className="w-full max-w-md">
        <CardHeader>
          <p className="vault-label">404</p>
          <CardTitle className="font-display text-[36px] leading-[42px]">
            Page not found
          </CardTitle>
          <CardDescription>
            That route does not exist in Money Snapshot.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/dashboard"
            className="inline-flex h-11 items-center justify-center rounded-[var(--radius-btn)] bg-gold px-5 text-sm font-medium text-primary-foreground"
          >
            Back to Dashboard
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
