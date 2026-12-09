import { passkeyAuthOptionsAction } from "@/lib/actions/app-lock";
import { noStoreJson, rejectUnsafeRequest } from "@/lib/app-lock/route-guard";

export async function POST(request: Request) {
  const rejected = rejectUnsafeRequest(request);
  if (rejected) return rejected;
  return noStoreJson(await passkeyAuthOptionsAction());
}
