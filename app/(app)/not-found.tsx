import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AppSegmentNotFound() {
  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Not Found
        </p>
        <CardTitle className="font-heading text-3xl font-semibold">
          Screen unavailable
        </CardTitle>
        <CardDescription>
          This section could not be found. Return to your dashboard to continue.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Link
          href="/dashboard"
          className="press inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground"
        >
          Go to Dashboard
        </Link>
      </CardContent>
    </Card>
  );
}
