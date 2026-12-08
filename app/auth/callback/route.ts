import { createClient } from "@/lib/supabase/server";
import { NextResponse, type NextRequest } from "next/server";

function sanitizeNextPath(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/dashboard";
  }
  return nextParam;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    const loginErrorUrl = new URL("/login", origin);
    loginErrorUrl.searchParams.set("error", error.message);
    return NextResponse.redirect(loginErrorUrl);
  }

  const fallbackUrl = new URL("/login", origin);
  fallbackUrl.searchParams.set(
    "error",
    "Could not complete authentication. Please try again.",
  );
  return NextResponse.redirect(fallbackUrl);
}
