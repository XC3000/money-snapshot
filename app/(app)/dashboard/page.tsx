import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { NetWorthCard } from "@/components/ui/net-worth-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

async function DashboardOverview() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let displayName: string | null = null;
  let totalOpeningBalance = 0;
  let accountCount = 0;
  let schemaPending = false;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError) {
    schemaPending = true;
  } else if (profile) {
    displayName = profile.display_name;
  }

  const { data: accounts, error: accountsError } = await supabase
    .from("accounts")
    .select("id, opening_balance, archived")
    .eq("user_id", user.id)
    .eq("archived", false);

  if (accountsError) {
    schemaPending = true;
  } else if (accounts) {
    accountCount = accounts.length;
    totalOpeningBalance = accounts.reduce(
      (sum, acc) => sum + Number(acc.opening_balance ?? 0),
      0,
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="vault-label">Snapshot</p>
          <h1 className="mt-1 font-display text-[36px] leading-[42px] tracking-tight text-ink">
            {displayName ? `Welcome, ${displayName}` : "Your Money Snapshot"}
          </h1>
        </div>
        {accountCount === 0 && !schemaPending ? (
          <Link
            href="/onboarding"
            className="inline-flex h-10 items-center justify-center rounded-[var(--radius-btn)] bg-gold px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Set up accounts
          </Link>
        ) : null}
      </div>

      {schemaPending ? (
        <Card>
          <CardHeader>
            <p className="vault-label">Database Setup</p>
            <CardTitle>Apply Phase 1 SQL Migration</CardTitle>
            <CardDescription>
              Run <code className="font-mono text-xs">supabase/migrations/0001_initial_schema.sql</code> in
              your Supabase SQL Editor to enable profiles, accounts, categories,
              transactions, and budgets.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <NetWorthCard
        amount={totalOpeningBalance}
        monthlyDelta={0}
        deltaLabel="across active accounts"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <p className="vault-label">Accounts</p>
            <CardTitle className="num text-2xl">{accountCount}</CardTitle>
            <CardDescription>
              {accountCount === 0
                ? "Add your bank, UPI, or cash accounts in onboarding."
                : "Active accounts synced with Supabase RLS."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/onboarding"
              className="text-sm font-medium text-ink underline underline-offset-4"
            >
              {accountCount === 0 ? "Start onboarding" : "Add more accounts"}
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="vault-label">Next Phase</p>
            <CardTitle>Phase 2: Transactions</CardTitle>
            <CardDescription>
              Account management, category chips, optimistic Add Transaction
              sheet, and URL-filtered ledger arrive in Phase 2.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-44 w-full rounded-[var(--radius-card)]" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-36 w-full rounded-[var(--radius-card)]" />
            <Skeleton className="h-36 w-full rounded-[var(--radius-card)]" />
          </div>
        </div>
      }
    >
      <DashboardOverview />
    </Suspense>
  );
}
