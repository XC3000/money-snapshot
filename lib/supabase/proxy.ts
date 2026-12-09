import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { enforceAppLock } from "../app-lock/enforce";
import { hasEnvVars } from "../utils";

const AUTH_PAGES = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/auth/login",
  "/auth/sign-up",
  "/auth/forgot-password",
]);

const PUBLIC_PATHS = new Set([
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/auth/confirm",
  "/auth/error",
  "/auth/login",
  "/auth/sign-up",
  "/auth/sign-up-success",
  "/auth/forgot-password",
  "/auth/update-password",
  "/instruments",
  "/offline",
  "/manifest.webmanifest",
  "/sw.js",
]);

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/instruments/")) return true;
  return false;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  if (!hasEnvVars) {
    return supabaseResponse;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Validate session locally via getClaims() (JWKS signature check, refreshes if expiring)
  // rather than hitting /auth/v1/user over HTTP on every navigation and prefetch.
  const { data: claimsData } = await supabase.auth.getClaims();
  const hasUser = Boolean(claimsData?.claims?.sub);

  const { pathname, search } = request.nextUrl;

  if (!hasUser && !isPublicPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (hasUser && AUTH_PAGES.has(pathname)) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  if (hasUser && claimsData?.claims) {
    // App lock: blocks pages, RSC payloads, prefetches and server actions
    // until this device unlocks with the PIN or a passkey.
    return enforceAppLock({
      request,
      supabase,
      claims: claimsData.claims as {
        sub: string;
        session_id?: unknown;
        amr?: unknown;
      },
      response: supabaseResponse,
    });
  }

  return supabaseResponse;
}
