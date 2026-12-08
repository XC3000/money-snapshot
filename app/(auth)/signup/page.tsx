import { Suspense } from "react";
import { SignupFormCard } from "@/components/features/auth/auth-forms";
import { Skeleton } from "@/components/ui/skeleton";

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <Skeleton className="h-[460px] w-full rounded-[var(--radius-card)]" />
      }
    >
      <SignupFormCard />
    </Suspense>
  );
}
