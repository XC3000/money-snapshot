import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function GlobalNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-10 text-foreground">
      <Card className="w-full max-w-md">
        <CardHeader>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            404
          </p>
          <CardTitle className="font-heading text-3xl font-semibold">
            Page not found
          </CardTitle>
          <CardDescription>
            That route does not exist in Paisa.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/dashboard"
            className="press inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground"
          >
            Back to Dashboard
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
