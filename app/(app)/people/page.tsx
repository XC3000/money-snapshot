import { Suspense } from "react";
import { getCachedPeopleSummary } from "@/lib/data/finance-cache";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import { PeopleView } from "@/components/features/people/people-view";
import { Skeleton } from "@/components/ui/skeleton";

async function PeopleData() {
  const session = await requireAuthSession();
  const summaries = await getCachedPeopleSummary(
    session.userId,
    session.accessToken,
    null,
    null,
  );
  return <PeopleView summaries={summaries} />;
}

export default function PeoplePage() {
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
      <PeopleData />
    </Suspense>
  );
}
