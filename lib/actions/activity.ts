"use server";

import { recordActivityLog } from "@/lib/data/activity-log";
import { createClient } from "@/lib/supabase/server";
import type { ActivityEntityType } from "@/lib/types/finance";

/**
 * Fallback audit writer called by the client when an optimistic background
 * mutation rejects unexpectedly (e.g. network drop or transient server failure)
 * so the failure is still captured in the user's read-only activity log.
 */
export async function logFailedMutationAction(input: {
  entityType: ActivityEntityType;
  entityId?: string | null;
  summary: string;
  errorMessage: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      status: "failed",
      summary: input.summary,
      details: {
        ...(input.details ?? {}),
        error: input.errorMessage,
      },
    });
  } catch {
    // Ignore secondary telemetry failures
  }
}
