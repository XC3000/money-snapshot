import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { UNLOCK_COOKIE } from "@/lib/app-lock/constants";
import { sanitizeNextPath } from "@/lib/app-lock/next-path";
import { getAppLockSecret, isUnlockedFor, verifyToken } from "@/lib/app-lock/tokens";
import { createClient } from "@/lib/supabase/server";
import { LockScreen } from "@/components/features/app-lock/lock-screen";

export const metadata: Metadata = {
  title: "Locked",
  robots: { index: false, follow: false },
};

async function LockGate({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const next = sanitizeNextPath(Array.isArray(params.next) ? params.next[0] : params.next);

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect(`/login?next=${encodeURIComponent(next)}`);

  const { data: status } = await supabase.rpc("get_app_lock_status");
  const row = (Array.isArray(status) ? status[0] : status) as
    | { enabled?: boolean; locked_until?: string | null }
    | undefined;
  if (!row?.enabled) redirect(next);

  const secret = getAppLockSecret();
  if (secret) {
    const token = await verifyToken((await cookies()).get(UNLOCK_COOKIE)?.value, "unlock", secret);
    const sid = typeof claims.session_id === "string" ? claims.session_id : "";
    if (isUnlockedFor(token, claims.sub, sid)) redirect(next);
  }

  return (
    <LockScreen
      next={next}
      email={typeof claims.email === "string" ? claims.email : null}
      initialLockedUntil={row?.locked_until ?? null}
    />
  );
}

export default function LockPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <main className="flex min-h-dvh w-full items-center justify-center bg-background px-6 py-10">
      <Suspense fallback={<div className="h-[560px] w-full max-w-xs" aria-busy="true" />}>
        <LockGate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
