import { Suspense } from "react";
import { ActivityLogView } from "@/components/features/activity/activity-log-view";
import { Skeleton } from "@/components/ui/skeleton";
import { getCachedActivityLogs } from "@/lib/data/finance-cache";
import { requireAuthSession } from "@/lib/supabase/auth-context";

async function ActivityContent() {
  const session = await requireAuthSession();
  const logs = await getCachedActivityLogs(session.userId, session.accessToken);
  return <ActivityLogView initialLogs={logs} />;
}

export default function ActivityPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-12 w-48" />
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      }
    >
      <ActivityContent />
    </Suspense>
  );
}
