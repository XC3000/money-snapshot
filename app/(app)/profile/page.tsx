import { Suspense } from "react";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import {
  getCachedCategoryUsage,
  getCachedShellData,
} from "@/lib/data/finance-cache";
import { ProfilePhase1Panel } from "@/components/features/profile/profile-phase1-panel";
import { Skeleton } from "@/components/ui/skeleton";

async function ProfileContent() {
  const session = await requireAuthSession();
  const [shellData, categoryUsage] = await Promise.all([
    getCachedShellData(session.userId, session.accessToken),
    getCachedCategoryUsage(session.userId, session.accessToken),
  ]);

  return (
    <ProfilePhase1Panel
      email={session.email ?? "Authenticated user"}
      displayName={shellData.displayName}
      initialCategories={shellData.categories}
      categoryUsage={categoryUsage}
    />
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <Skeleton className="h-12 w-56" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-56 w-full rounded-3xl" />
            <Skeleton className="h-56 w-full rounded-3xl" />
          </div>
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
