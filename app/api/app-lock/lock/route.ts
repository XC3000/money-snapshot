import { NextResponse } from "next/server";
import { setLockedCookie } from "@/lib/app-lock/server-cookies";
import { createClient } from "@/lib/supabase/server";

/**
 * Locks this session. POST-only so `navigator.sendBeacon` can call it while
 * the page is being hidden (no awaiting a server action from `pagehide`).
 */
export async function POST() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (claims?.sub) {
    await setLockedCookie(
      claims.sub,
      typeof claims.session_id === "string" ? claims.session_id : "",
    );
  }
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
