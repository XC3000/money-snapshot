import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { RecentTransactionsPanel } from "@/components/features/dashboard/recent-transactions-panel";
import { Panel } from "@/components/ui/fields";
import { NetWorthCard } from "@/components/ui/net-worth-card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ACCOUNT_TYPE_META } from "@/lib/format/icons";
import type { AccountType, TransactionRecord } from "@/lib/types/finance";

async function DashboardOverview() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [profileRes, accountsRes, recentTxRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("account_balances")
      .select("id, type, current_balance, archived")
      .eq("user_id", user.id)
      .eq("archived", false),
    supabase
      .from("transactions")
      .select(
        "id, account_id, category_id, kind, amount, occurred_on, note, transfer_account_id, created_at",
      )
      .eq("user_id", user.id)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const displayName = !profileRes.error
    ? (profileRes.data?.display_name ?? null)
    : null;

  const accounts = !accountsRes.error && accountsRes.data ? accountsRes.data : [];
  let totalBalance = 0;
  const byType = new Map<string, number>();

  for (const acc of accounts) {
    const bal = Number(acc.current_balance ?? 0);
    totalBalance += bal;
    byType.set(acc.type, (byType.get(acc.type) ?? 0) + bal);
  }

  const recentTransactions: TransactionRecord[] = (
    !recentTxRes.error && recentTxRes.data ? recentTxRes.data : []
  ).map((row) => ({
    ...row,
    amount: Number(row.amount),
  }));

  const firstName =
    displayName?.split(" ")[0] || user.email?.split("@")[0] || "friend";

  const breakdown = Array.from(byType.entries()).map(([type, amount]) => ({
    label: ACCOUNT_TYPE_META[type as AccountType]?.label ?? type,
    amount,
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`Namaste, ${firstName}`}
        title="Your money, at a glance"
        action={
          <Link
            href="/month"
            className="press inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            Open month view
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />

      <div className="stagger grid gap-4 lg:grid-cols-3">
        <NetWorthCard
          className="lg:col-span-2"
          amount={totalBalance}
          monthlyDelta={0}
          deltaLabel="across active accounts"
          breakdown={breakdown}
        />

        <Panel title="Accounts" className="rounded-3xl">
          <div className="flex flex-1 flex-col justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="font-heading text-3xl font-semibold tabular-nums">
                {accounts.length}
              </p>
              <p className="text-sm text-muted-foreground">
                {accounts.length === 0
                  ? "Add a bank, UPI wallet, or cash account to record transactions."
                  : "Active accounts synced with SQL balances."}
              </p>
            </div>
            <Link
              href="/accounts"
              className="press inline-flex h-10 items-center justify-center rounded-xl bg-secondary px-4 text-sm font-medium text-secondary-foreground hover:bg-secondary/80"
            >
              Manage accounts
            </Link>
          </div>
        </Panel>
      </div>

      <RecentTransactionsPanel transactions={recentTransactions} />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-52 w-full rounded-3xl" />
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      }
    >
      <DashboardOverview />
    </Suspense>
  );
}
