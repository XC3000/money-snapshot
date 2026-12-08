import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProfilePhase1Panel } from "@/components/features/profile/profile-phase1-panel";
import { Skeleton } from "@/components/ui/skeleton";
import type { CategoryRecord } from "@/lib/types/finance";

async function ProfileContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [profileRes, categoriesRes, txCatsRes, budgetCatsRes] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("display_name")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("categories")
        .select("id, name, kind, icon, color, is_default")
        .eq("user_id", user.id)
        .order("is_default", { ascending: false })
        .order("name", { ascending: true }),
      supabase
        .from("transactions")
        .select("category_id")
        .eq("user_id", user.id)
        .not("category_id", "is", null),
      supabase
        .from("budgets")
        .select("category_id")
        .eq("user_id", user.id),
    ]);

  const displayName =
    !profileRes.error && profileRes.data ? profileRes.data.display_name : null;

  const categories: CategoryRecord[] =
    !categoriesRes.error && categoriesRes.data ? categoriesRes.data : [];

  const categoryUsage: Record<string, number> = {};
  for (const row of txCatsRes.data ?? []) {
    if (row.category_id) {
      categoryUsage[row.category_id] =
        (categoryUsage[row.category_id] ?? 0) + 1;
    }
  }
  for (const row of budgetCatsRes.data ?? []) {
    if (row.category_id) {
      categoryUsage[row.category_id] =
        (categoryUsage[row.category_id] ?? 0) + 1;
    }
  }

  return (
    <ProfilePhase1Panel
      email={user.email ?? "Authenticated user"}
      displayName={displayName}
      initialCategories={categories}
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
