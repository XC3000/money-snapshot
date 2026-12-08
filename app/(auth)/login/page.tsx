import { Suspense } from "react";
import { LoginFormCard } from "@/components/features/auth/auth-forms";
import { Skeleton } from "@/components/ui/skeleton";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <Skeleton className="h-[460px] w-full rounded-[var(--radius-card)]" />
      }
    >
      <LoginFormCard />
    </Suspense>
  );
}
