import { Suspense } from "react";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import { getCachedPeople, getCachedShellData } from "@/lib/data/finance-cache";
import { AppNavigationShell } from "@/components/features/app-shell";
import { Skeleton } from "@/components/ui/skeleton";

async function AuthenticatedAppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAuthSession();
  const [{ displayName, accounts, categories }, people] = await Promise.all([
    getCachedShellData(session.userId, session.accessToken),
    getCachedPeople(session.userId, session.accessToken),
  ]);

  return (
    <AppNavigationShell
      userEmail={session.email}
      displayName={displayName}
      initialAccounts={accounts}
      initialCategories={categories}
      initialPeople={people}
    >
      {children}
    </AppNavigationShell>
  );
}

function AppShellSkeleton() {
  return (
    <div className="flex min-h-dvh w-full bg-background">
      <aside className="hidden h-dvh w-64 shrink-0 flex-col gap-5 border-r border-sidebar-border bg-sidebar px-4 py-5 lg:flex">
        <Skeleton className="h-8 w-28" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
        <div className="flex flex-col gap-1.5 pt-2">
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
      </aside>
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 pt-6 pb-28 md:px-8">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-28 w-full rounded-3xl" />
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AuthenticatedAppShell>{children}</AuthenticatedAppShell>
    </Suspense>
  );
}
