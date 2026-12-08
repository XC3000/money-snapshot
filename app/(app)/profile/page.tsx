import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProfilePhase1Panel } from "@/components/features/profile/profile-phase1-panel";
import { Skeleton } from "@/components/ui/skeleton";

async function ProfileContent() {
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
    <ProfilePhase1Panel
      email={user.email ?? "Authenticated user"}
      displayName={displayName}
    />
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <Skeleton className="h-64 w-full rounded-[var(--radius-card)]" />
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
