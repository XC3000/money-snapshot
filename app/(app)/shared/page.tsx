import { Suspense } from "react";
import { requireAuthSession } from "@/lib/supabase/auth-context";
import { getSharedWithMe } from "@/lib/data/shared-with-me";
import { SharedWithMeView } from "@/components/features/people/shared-with-me-view";
import { Skeleton } from "@/components/ui/skeleton";

async function SharedData() {
  await requireAuthSession();
  const rows = await getSharedWithMe();
  return <SharedWithMeView rows={rows} />;
}

export default function SharedPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-56" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      }
    >
      <SharedData />
    </Suspense>
  );
}
