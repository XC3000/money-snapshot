import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppNavigationShell } from "@/components/features/app-shell";
import { Skeleton } from "@/components/ui/skeleton";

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

  let displayName: string | null = null;
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!error && profile) {
    displayName = profile.display_name;
  }

  return (
    <AppNavigationShell userEmail={user.email} displayName={displayName}>
      {children}
    </AppNavigationShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-bg p-6">
          <div className="mx-auto flex max-w-5xl flex-col gap-4">
            <Skeleton className="h-12 w-48" />
            <Skeleton className="h-44 w-full rounded-[var(--radius-card)]" />
            <Skeleton className="h-24 w-full rounded-[var(--radius-card)]" />
          </div>
        </div>
      }
    >
      <AuthenticatedAppShell>{children}</AuthenticatedAppShell>
    </Suspense>
  );
}
