import { NextResponse } from "next/server";

/**
 * Lock-screen endpoints only accept same-origin JSON. A JSON content type
 * forces a CORS preflight, and the Origin check rejects cross-site posts.
 */
export function rejectUnsafeRequest(request: Request): NextResponse | null {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return NextResponse.json({ ok: false, error: "Bad request." }, { status: 415 });
  }
  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    try {
      if (!host || new URL(origin).host !== host) {
        return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
    }
  }
  return null;
}

export function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
