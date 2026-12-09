import { unlockWithPinAction } from "@/lib/actions/app-lock";
import { noStoreJson, rejectUnsafeRequest } from "@/lib/app-lock/route-guard";

export async function POST(request: Request) {
  const rejected = rejectUnsafeRequest(request);
  if (rejected) return rejected;
  const body = (await request.json().catch(() => null)) as { pin?: unknown } | null;
  const pin = typeof body?.pin === "string" ? body.pin : "";
  return noStoreJson(await unlockWithPinAction(pin));
}
