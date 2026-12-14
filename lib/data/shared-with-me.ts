import { createClient } from "@/lib/supabase/server";
import type {
  SharedExpenseEvent,
  SharedExpenseForMe,
} from "@/lib/types/finance";

/**
 * Expenses other users tagged the signed-in user on (matched by verified
 * email in the security-definer RPC `shared_expenses_for_me`).
 *
 * Deliberately NOT cached: the owner's edits invalidate the owner's cache
 * tags, never this user's, so a cached copy would go stale silently.
 */
export async function getSharedWithMe(): Promise<SharedExpenseForMe[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("shared_expenses_for_me");
  if (error || !Array.isArray(data)) {
    if (error) console.error("[shared_expenses_for_me]", error.message);
    return [];
  }
  return (data as Record<string, unknown>[]).map((r) => ({
    share_id: String(r.share_id),
    owner_id: String(r.owner_id ?? ""),
    owner_name: String(r.owner_name ?? "Someone"),
    title: (r.title as string | null) ?? null,
    occurred_on: String(r.occurred_on),
    total_amount: Number(r.total_amount ?? 0),
    category_name: (r.category_name as string | null) ?? null,
    share_amount: Number(r.share_amount ?? 0),
    settled_at: (r.settled_at as string | null) ?? null,
    returned_amount: Number(r.returned_amount ?? 0),
    settled_amount: Number(r.settled_amount ?? 0),
    events: Array.isArray(r.events)
      ? (r.events as Record<string, unknown>[]).map(
          (ev): SharedExpenseEvent => ({
            id: String(ev.id ?? ""),
            kind: ev.kind === "return" ? "return" : "settlement",
            amount: Number(ev.amount ?? 0),
            occurred_at: String(ev.occurred_at ?? ""),
            note: (ev.note as string | null) ?? null,
          }),
        )
      : [],
  }));
}
