import { updateTag } from "next/cache";
import { formatINR } from "@/lib/format/currency";
import type { createClient } from "@/lib/supabase/server";
import type { ActivityEntityType } from "@/lib/types/finance";
import { userTags } from "./cache-tags";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface ActivityLogInput {
  userId: string;
  action: string;
  entityType: ActivityEntityType;
  entityId?: string | null;
  status?: "succeeded" | "failed";
  summary: string;
  details?: Record<string, unknown>;
}

/**
 * Appends an immutable entry to `public.activity_logs` and expires the user's
 * cached activity tag. Never throws so primary financial actions aren't blocked.
 */
export async function recordActivityLog(
  supabase: SupabaseServerClient,
  entry: ActivityLogInput,
): Promise<void> {
  try {
    const { error } = await supabase.from("activity_logs").insert({
      user_id: entry.userId,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      status: entry.status ?? "succeeded",
      summary: entry.summary,
      details: entry.details ?? {},
    });
    if (error) {
      console.error("[activity_logs] insert failed:", error.message);
      return;
    }
    updateTag(userTags.activity(entry.userId));
  } catch (err) {
    console.error("[activity_logs] unexpected insert error:", err);
  }
}

export function formatTransactionSummary(
  verb: string,
  tx: {
    kind: string;
    amount: number;
    title?: string | null;
    occurred_on?: string;
  },
): string {
  const kindLabel =
    tx.kind === "income"
      ? "income"
      : tx.kind === "transfer"
        ? "transfer"
        : "expense";
  const label = tx.title?.trim() ? ` · ${tx.title.trim()}` : "";
  return `${verb} ${kindLabel} ${formatINR(tx.amount)}${label}`;
}
