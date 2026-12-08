import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingWizard } from "@/components/features/onboarding/onboarding-wizard";
import { Skeleton } from "@/components/ui/skeleton";

async function OnboardingContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let initialName: string | null = null;
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!error && profile?.display_name) {
    initialName = profile.display_name;
  }

  return <OnboardingWizard initialName={initialName} />;
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <Skeleton className="mx-auto h-72 max-w-lg rounded-[var(--radius-card)]" />
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
