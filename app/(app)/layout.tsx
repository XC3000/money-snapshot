import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppNavigationShell } from "@/components/features/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import type { AccountRecord, CategoryRecord } from "@/lib/types/finance";

async function AuthenticatedAppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [profileRes, accountsRes, categoriesRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("account_balances")
      .select("id, name, type, opening_balance, current_balance, archived, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, kind, icon, color, is_default")
      .eq("user_id", user.id)
      .order("is_default", { ascending: false })
      .order("name", { ascending: true }),
  ]);

  const displayName = !profileRes.error
    ? (profileRes.data?.display_name ?? null)
    : null;

  const accounts: AccountRecord[] = (!accountsRes.error && accountsRes.data
    ? accountsRes.data
    : []
  ).map((a) => ({
    ...a,
    opening_balance: Number(a.opening_balance),
    current_balance: Number(a.current_balance),
  }));

  const categories: CategoryRecord[] =
    !categoriesRes.error && categoriesRes.data ? categoriesRes.data : [];

  return (
    <AppNavigationShell
      userEmail={user.email}
      displayName={displayName}
      initialAccounts={accounts}
      initialCategories={categories}
    >
      {children}
    </AppNavigationShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-6">
          <div className="mx-auto flex max-w-5xl flex-col gap-4">
            <Skeleton className="h-12 w-48" />
            <Skeleton className="h-44 w-full rounded-3xl" />
            <Skeleton className="h-24 w-full rounded-3xl" />
          </div>
        </div>
      }
    >
      <AuthenticatedAppShell>{children}</AuthenticatedAppShell>
    </Suspense>
  );
}
