import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { passkeyAuthVerifyAction } from "@/lib/actions/app-lock";
import { noStoreJson, rejectUnsafeRequest } from "@/lib/app-lock/route-guard";

export async function POST(request: Request) {
  const rejected = rejectUnsafeRequest(request);
  if (rejected) return rejected;
  const body = (await request.json().catch(() => null)) as
    | { response?: AuthenticationResponseJSON }
    | null;
  if (!body?.response || typeof body.response.id !== "string") {
    return noStoreJson({ ok: false, error: "Bad request." }, 400);
  }
  return noStoreJson(await passkeyAuthVerifyAction(body.response));
}
