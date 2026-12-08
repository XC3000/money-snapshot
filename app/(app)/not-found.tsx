import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AppSegmentNotFound() {
  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <p className="vault-label">Not Found</p>
        <CardTitle className="font-display text-[32px] leading-[38px]">
          Screen unavailable
        </CardTitle>
        <CardDescription>
          This section could not be found. Return to your dashboard to continue.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Link
          href="/dashboard"
          className="inline-flex h-11 items-center justify-center rounded-[var(--radius-btn)] bg-gold px-5 text-sm font-medium text-primary-foreground"
        >
          Go to Dashboard
        </Link>
      </CardContent>
    </Card>
  );
}
