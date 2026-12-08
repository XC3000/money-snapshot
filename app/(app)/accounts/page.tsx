import { Suspense } from "react";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import { getCachedShellData } from "@/lib/data/finance-cache";
import { AccountsView } from "@/components/features/accounts/accounts-view";
import { Skeleton } from "@/components/ui/skeleton";

async function AccountsData() {
  const session = await requireAuthSession();
  const { accounts } = await getCachedShellData(
    session.userId,
    session.accessToken,
  );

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
