import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AccountsView } from "@/components/features/accounts/accounts-view";
import { Skeleton } from "@/components/ui/skeleton";
import type { AccountRecord } from "@/lib/types/finance";

async function AccountsData() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data } = await supabase
    .from("account_balances")
    .select("id, name, type, opening_balance, current_balance, archived, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  const accounts: AccountRecord[] = (data ?? []).map((a) => ({
    ...a,
    opening_balance: Number(a.opening_balance),
    current_balance: Number(a.current_balance),
  }));

  return <AccountsView initialAccounts={accounts} />;
}

export default function AccountsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-48" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-24 rounded-2xl" />
            <Skeleton className="h-24 rounded-2xl" />
          </div>
          <Skeleton className="h-44 rounded-2xl" />
        </div>
      }
    >
      <AccountsData />
    </Suspense>
  );
}
