"use server";

import { updateTag } from "next/cache";
import { recordActivityLog } from "@/lib/data/activity-log";
import { userTags } from "@/lib/data/cache-tags";
import { extractErrorDetails, extractErrorReason } from "@/lib/format/error";
import { createClient } from "@/lib/supabase/server";
import type { PersonRecord } from "@/lib/types/finance";
import { savePersonSchema, type SavePersonInput } from "@/lib/validation/people";

const PERSON_SELECT = "id, name, email, archived, created_at, linked_user_id";

export interface SavePersonResult {
  ok: boolean;
  person?: PersonRecord;
  error?: string;
}

async function getUserClient() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  return { supabase, user: error ? null : user };
}

function invalidatePeople(userId: string, includeTransactions = false) {
  updateTag(userTags.people(userId));
  if (includeTransactions) {
    // Settling changes "your spend" on the expense, so every spend total
    // (dashboard, month, split, ledger) must refetch.
    updateTag(userTags.transactions(userId));
    updateTag(userTags.shell(userId));
  }
}

function friendlyDbError(message: string | undefined, fallback: string) {
  if (!message) return fallback;
  if (message.includes("people_user_email_unique")) {
    return "You already have a person with that email.";
  }
  return message;
}

export async function savePersonAction(
  input: SavePersonInput,
): Promise<SavePersonResult> {
  const parsed = savePersonSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the person's details.",
    };
  }

  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const payload = {
    name: parsed.data.name,
    email: parsed.data.email ? parsed.data.email : null,
  };

  if (payload.email && payload.email === user.email?.toLowerCase()) {
    return { ok: false, error: "That's your own email." };
  }

  const query = parsed.data.id
    ? supabase
        .from("people")
        .update(payload)
        .eq("id", parsed.data.id)
        .eq("user_id", user.id)
    : supabase.from("people").insert({ user_id: user.id, ...payload });

  const { data, error } = await query.select(PERSON_SELECT).single();
  const verb = parsed.data.id ? "update" : "add";

  if (error || !data) {
    const errMsg = friendlyDbError(error?.message, `Could not ${verb} person.`);
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "person",
      entityId: parsed.data.id ?? null,
      status: "failed",
      summary: `Failed to ${verb} person ${payload.name}`,
      details: { error: errMsg, ...extractErrorDetails(error) },
    });
    return { ok: false, error: errMsg };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: parsed.data.id ? "person.updated" : "person.created",
    entityType: "person",
    entityId: data.id,
    status: "succeeded",
    summary: `${parsed.data.id ? "Updated" : "Added"} person ${data.name}`,
    details: {
      has_email: Boolean(data.email),
      linked: Boolean(data.linked_user_id),
    },
  });

  invalidatePeople(user.id);
  // The DB trigger also added (or linked) this user in the other person's
  // list, so their cached people list must refetch too.
  if (data.linked_user_id) {
    updateTag(userTags.people(data.linked_user_id));
  }
  return { ok: true, person: data as PersonRecord };
}

export async function toggleArchivePersonAction(
  personId: string,
  archived: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { data, error } = await supabase
    .from("people")
    .update({ archived })
    .eq("id", personId)
    .eq("user_id", user.id)
    .select("name")
    .single();

  if (error || !data) {
    const errMsg = extractErrorReason(error, "Person not found.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "person",
      entityId: personId,
      status: "failed",
      summary: `Failed to ${archived ? "archive" : "restore"} person`,
      details: { error: errMsg, ...extractErrorDetails(error) },
    });
    return { ok: false, error: errMsg };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: archived ? "person.archived" : "person.restored",
    entityType: "person",
    entityId: personId,
    status: "succeeded",
    summary: `${archived ? "Archived" : "Restored"} person ${data.name}`,
  });

  invalidatePeople(user.id);
  return { ok: true };
}

/**
 * Delete a person. If they are tagged on any expense, archive instead so
 * history and "owes me" balances are kept.
 */
export async function deletePersonAction(
  personId: string,
): Promise<{ ok: boolean; archived?: boolean; error?: string }> {
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { count } = await supabase
    .from("transaction_people")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("person_id", personId);

  if ((count ?? 0) > 0) {
    const res = await toggleArchivePersonAction(personId, true);
    return { ...res, archived: res.ok };
  }

  const { data, error } = await supabase
    .from("people")
    .delete()
    .eq("id", personId)
    .eq("user_id", user.id)
    .select("name")
    .single();

  if (error || !data) {
    const errMsg = extractErrorReason(error, "Person not found.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "person",
      entityId: personId,
      status: "failed",
      summary: "Failed to delete person",
      details: { error: errMsg, ...extractErrorDetails(error) },
    });
    return { ok: false, error: errMsg };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "person.deleted",
    entityType: "person",
    entityId: personId,
    status: "succeeded",
    summary: `Deleted person ${data.name}`,
  });

  invalidatePeople(user.id);
  return { ok: true };
}

/** Mark one person's share on one expense as settled (or unsettled). */
export async function settleShareAction(
  transactionId: string,
  personId: string,
  settled: boolean,
): Promise<{ ok: boolean; settledAt?: string | null; error?: string }> {
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const settledAt = settled ? new Date().toISOString() : null;
  const { data, error } = await supabase
    .from("transaction_people")
    .update({ settled_at: settledAt })
    .eq("user_id", user.id)
    .eq("transaction_id", transactionId)
    .eq("person_id", personId)
    .select("share_amount, people(name)")
    .single();

  if (error || !data) {
    const errMsg = extractErrorReason(error, "Share not found.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "person",
      entityId: personId,
      status: "failed",
      summary: `Failed to ${settled ? "settle" : "reopen"} share`,
      details: {
        error: errMsg,
        ...extractErrorDetails(error),
        transaction_id: transactionId,
      },
    });
    return { ok: false, error: errMsg };
  }

  const person = data.people as unknown as { name: string } | null;
  await recordActivityLog(supabase, {
    userId: user.id,
    action: settled ? "person.share_settled" : "person.share_reopened",
    entityType: "person",
    entityId: personId,
    status: "succeeded",
    summary: `${settled ? "Settled" : "Reopened"} ₹${Number(data.share_amount).toLocaleString("en-IN")} share with ${person?.name ?? "person"}`,
    details: { transaction_id: transactionId },
  });

  invalidatePeople(user.id, true);
  return { ok: true, settledAt };
}

/** Settle every outstanding share for a person. */
export async function settleAllForPersonAction(
  personId: string,
): Promise<{ ok: boolean; count?: number; error?: string }> {
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { data, error } = await supabase
    .from("transaction_people")
    .update({ settled_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("person_id", personId)
    .is("settled_at", null)
    .select("share_amount");

  if (error) {
    const errMsg = extractErrorReason(error, "Could not settle shares.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "person",
      entityId: personId,
      status: "failed",
      summary: "Failed to settle all shares",
      details: { error: errMsg, ...extractErrorDetails(error) },
    });
    return { ok: false, error: errMsg };
  }

  const total = (data ?? []).reduce((s, r) => s + Number(r.share_amount), 0);
  await recordActivityLog(supabase, {
    userId: user.id,
    action: "person.settled_all",
    entityType: "person",
    entityId: personId,
    status: "succeeded",
    summary: `Settled ${data?.length ?? 0} shares (₹${total.toLocaleString("en-IN")})`,
  });

  invalidatePeople(user.id, true);
  return { ok: true, count: data?.length ?? 0 };
}
