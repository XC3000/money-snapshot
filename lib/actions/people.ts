"use server";

import { updateTag } from "next/cache";
import { recordActivityLog } from "@/lib/data/activity-log";
import { userTags } from "@/lib/data/cache-tags";
import { extractErrorDetails, extractErrorReason } from "@/lib/format/error";
import { createClient } from "@/lib/supabase/server";
import type {
  PersonRecord,
  TransactionReturn,
  TransactionShareSettlement,
} from "@/lib/types/finance";
import {
  recordReturnSchema,
  recordSettlementSchema,
  savePersonSchema,
  updateReturnSchema,
  type RecordReturnInput,
  type RecordSettlementInput,
  type SavePersonInput,
  type UpdateReturnInput,
} from "@/lib/validation/people";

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
    // Settling & returns change net spend and account balances, so every
    // spend total and account balance must refetch.
    updateTag(userTags.transactions(userId));
    updateTag(userTags.accounts(userId));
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

  let updateFields: { name: string; email?: string | null } = payload;

  if (parsed.data.id) {
    const { data: existing } = await supabase
      .from("people")
      .select(PERSON_SELECT)
      .eq("id", parsed.data.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing?.linked_user_id) {
      const existingEmail = existing.email?.toLowerCase() ?? null;
      const nextEmail = payload.email?.toLowerCase() ?? null;
      if (existingEmail !== nextEmail) {
        invalidatePeople(user.id);
        return {
          ok: false,
          person: existing as PersonRecord,
          error:
            "Email cannot be changed once this person is verified on Paisa.",
        };
      }
      updateFields = { name: payload.name };
    }
  }

  const query = parsed.data.id
    ? supabase
        .from("people")
        .update(updateFields)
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

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

/** Mark one person's share on one expense as settled (full remaining) or reopened. */
export async function settleShareAction(
  transactionId: string,
  personId: string,
  settled: boolean,
): Promise<{
  ok: boolean;
  settledAt?: string | null;
  settlement?: TransactionShareSettlement;
  error?: string;
}> {
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { data: shareRow, error: shareErr } = await supabase
    .from("transaction_people")
    .select("share_amount, people(name)")
    .eq("user_id", user.id)
    .eq("transaction_id", transactionId)
    .eq("person_id", personId)
    .maybeSingle();

  if (shareErr || !shareRow) {
    return {
      ok: false,
      error: extractErrorReason(shareErr, "Share not found."),
    };
  }

  const person = shareRow.people as unknown as { name: string } | null;

  if (!settled) {
    const { error: delErr } = await supabase
      .from("transaction_share_settlements")
      .delete()
      .eq("user_id", user.id)
      .eq("transaction_id", transactionId)
      .eq("person_id", personId);

    if (delErr) {
      const errMsg = extractErrorReason(delErr, "Could not reopen share.");
      await recordActivityLog(supabase, {
        userId: user.id,
        action: "mutation.failed",
        entityType: "person",
        entityId: personId,
        status: "failed",
        summary: "Failed to reopen share",
        details: {
          error: errMsg,
          ...extractErrorDetails(delErr),
          transaction_id: transactionId,
        },
      });
      return { ok: false, error: errMsg };
    }

    await recordActivityLog(supabase, {
      userId: user.id,
      action: "person.share_reopened",
      entityType: "person",
      entityId: personId,
      status: "succeeded",
      summary: `Reopened ₹${Number(shareRow.share_amount).toLocaleString("en-IN")} share with ${person?.name ?? "person"}`,
      details: { transaction_id: transactionId },
    });

    invalidatePeople(user.id, true);
    return { ok: true, settledAt: null };
  }

  const [{ data: retRows }, { data: setRows }] = await Promise.all([
    supabase
      .from("transaction_return_shares")
      .select("amount")
      .eq("user_id", user.id)
      .eq("transaction_id", transactionId)
      .eq("person_id", personId),
    supabase
      .from("transaction_share_settlements")
      .select("amount")
      .eq("user_id", user.id)
      .eq("transaction_id", transactionId)
      .eq("person_id", personId),
  ]);

  const returned = (retRows ?? []).reduce((s, r) => s + Number(r.amount), 0);
  const alreadySettled = (setRows ?? []).reduce((s, r) => s + Number(r.amount), 0);
  const remaining = roundCurrency(
    Math.max(0, Number(shareRow.share_amount) - returned) - alreadySettled,
  );

  if (remaining <= 0) {
    invalidatePeople(user.id, true);
    return { ok: true, settledAt: new Date().toISOString() };
  }

  const settledAt = new Date().toISOString();
  const { data: inserted, error: insertErr } = await supabase
    .from("transaction_share_settlements")
    .insert({
      user_id: user.id,
      transaction_id: transactionId,
      person_id: personId,
      amount: remaining,
      settled_at: settledAt,
      note: null,
    })
    .select("id, person_id, amount, settled_at, note")
    .single();

  if (insertErr || !inserted) {
    const errMsg = extractErrorReason(insertErr, "Could not settle share.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "person",
      entityId: personId,
      status: "failed",
      summary: "Failed to settle share",
      details: {
        error: errMsg,
        ...extractErrorDetails(insertErr),
        transaction_id: transactionId,
      },
    });
    return { ok: false, error: errMsg };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "person.share_settled",
    entityType: "person",
    entityId: personId,
    status: "succeeded",
    summary: `Settled ₹${remaining.toLocaleString("en-IN")} share with ${person?.name ?? "person"}`,
    details: { transaction_id: transactionId, amount: remaining },
  });

  invalidatePeople(user.id, true);
  return {
    ok: true,
    settledAt: inserted.settled_at,
    settlement: {
      id: inserted.id,
      person_id: inserted.person_id,
      amount: Number(inserted.amount),
      settled_at: inserted.settled_at,
      note: inserted.note,
    },
  };
}

/** Settle every outstanding share (remaining after returns & partial payments) for a person. */
export async function settleAllForPersonAction(
  personId: string,
): Promise<{ ok: boolean; count?: number; error?: string }> {
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const [{ data: shares, error: sharesErr }, { data: returns }, { data: settlements }] =
    await Promise.all([
      supabase
        .from("transaction_people")
        .select("transaction_id, share_amount")
        .eq("user_id", user.id)
        .eq("person_id", personId),
      supabase
        .from("transaction_return_shares")
        .select("transaction_id, amount")
        .eq("user_id", user.id)
        .eq("person_id", personId),
      supabase
        .from("transaction_share_settlements")
        .select("transaction_id, amount")
        .eq("user_id", user.id)
        .eq("person_id", personId),
    ]);

  if (sharesErr) {
    return {
      ok: false,
      error: extractErrorReason(sharesErr, "Could not load shares."),
    };
  }

  const returnedByTx = new Map<string, number>();
  for (const r of returns ?? []) {
    returnedByTx.set(
      r.transaction_id,
      (returnedByTx.get(r.transaction_id) ?? 0) + Number(r.amount),
    );
  }
  const settledByTx = new Map<string, number>();
  for (const s of settlements ?? []) {
    settledByTx.set(
      s.transaction_id,
      (settledByTx.get(s.transaction_id) ?? 0) + Number(s.amount),
    );
  }

  const now = new Date().toISOString();
  const inserts = (shares ?? [])
    .map((sh) => {
      const ret = returnedByTx.get(sh.transaction_id) ?? 0;
      const paid = settledByTx.get(sh.transaction_id) ?? 0;
      const remaining = roundCurrency(
        Math.max(0, Number(sh.share_amount) - ret) - paid,
      );
      return remaining > 0
        ? {
            user_id: user.id,
            transaction_id: sh.transaction_id,
            person_id: personId,
            amount: remaining,
            settled_at: now,
            note: null,
          }
        : null;
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  if (inserts.length === 0) {
    return { ok: true, count: 0 };
  }

  const { error: insertErr } = await supabase
    .from("transaction_share_settlements")
    .insert(inserts);

  if (insertErr) {
    const errMsg = extractErrorReason(insertErr, "Could not settle shares.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "person",
      entityId: personId,
      status: "failed",
      summary: "Failed to settle all shares",
      details: { error: errMsg, ...extractErrorDetails(insertErr) },
    });
    return { ok: false, error: errMsg };
  }

  const total = inserts.reduce((s, r) => s + r.amount, 0);
  await recordActivityLog(supabase, {
    userId: user.id,
    action: "person.settled_all",
    entityType: "person",
    entityId: personId,
    status: "succeeded",
    summary: `Settled ${inserts.length} shares (₹${total.toLocaleString("en-IN")})`,
  });

  invalidatePeople(user.id, true);
  return { ok: true, count: inserts.length };
}

/** Record a timestamped partial or full settlement for a person's share. */
export async function recordPartialSettlementAction(
  input: RecordSettlementInput,
): Promise<{
  ok: boolean;
  settlement?: TransactionShareSettlement;
  error?: string;
}> {
  const parsed = recordSettlementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check settlement details.",
    };
  }

  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { transactionId, personId, note } = parsed.data;
  const amount = roundCurrency(parsed.data.amount);
  const settledAt = new Date(parsed.data.settledAt).toISOString();

  const [{ data: shareRow }, { data: retRows }, { data: setRows }] =
    await Promise.all([
      supabase
        .from("transaction_people")
        .select("share_amount, people(name)")
        .eq("user_id", user.id)
        .eq("transaction_id", transactionId)
        .eq("person_id", personId)
        .maybeSingle(),
      supabase
        .from("transaction_return_shares")
        .select("amount")
        .eq("user_id", user.id)
        .eq("transaction_id", transactionId)
        .eq("person_id", personId),
      supabase
        .from("transaction_share_settlements")
        .select("amount")
        .eq("user_id", user.id)
        .eq("transaction_id", transactionId)
        .eq("person_id", personId),
    ]);

  if (!shareRow) {
    return { ok: false, error: "Tagged share not found." };
  }

  const returned = (retRows ?? []).reduce((s, r) => s + Number(r.amount), 0);
  const alreadySettled = (setRows ?? []).reduce((s, r) => s + Number(r.amount), 0);
  const remaining = roundCurrency(
    Math.max(0, Number(shareRow.share_amount) - returned) - alreadySettled,
  );

  if (amount > remaining + 0.004) {
    return {
      ok: false,
      error:
        remaining <= 0
          ? "This share is already settled."
          : `Amount exceeds remaining balance (₹${remaining.toLocaleString("en-IN")}).`,
    };
  }

  const { data: inserted, error } = await supabase
    .from("transaction_share_settlements")
    .insert({
      user_id: user.id,
      transaction_id: transactionId,
      person_id: personId,
      amount,
      settled_at: settledAt,
      note: note?.trim() ? note.trim() : null,
    })
    .select("id, person_id, amount, settled_at, note")
    .single();

  if (error || !inserted) {
    const errMsg = extractErrorReason(error, "Could not record settlement.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "person",
      entityId: personId,
      status: "failed",
      summary: "Failed to record settlement",
      details: {
        error: errMsg,
        ...extractErrorDetails(error),
        transaction_id: transactionId,
      },
    });
    return { ok: false, error: errMsg };
  }

  const person = shareRow.people as unknown as { name: string } | null;
  const isFull = amount >= remaining - 0.004;
  await recordActivityLog(supabase, {
    userId: user.id,
    action: isFull ? "person.share_settled" : "person.share_partial_settled",
    entityType: "person",
    entityId: personId,
    status: "succeeded",
    summary: `${isFull ? "Settled" : "Recorded partial payment of"} ₹${amount.toLocaleString("en-IN")} from ${person?.name ?? "person"}`,
    details: {
      transaction_id: transactionId,
      amount,
      settled_at: inserted.settled_at,
      note: inserted.note,
    },
  });

  invalidatePeople(user.id, true);
  return {
    ok: true,
    settlement: {
      id: inserted.id,
      person_id: inserted.person_id,
      amount: Number(inserted.amount),
      settled_at: inserted.settled_at,
      note: inserted.note,
    },
  };
}

/** Remove a recorded settlement entry and re-open the balance. */
export async function deleteSettlementAction(
  settlementId: string,
): Promise<{ ok: boolean; error?: string }> {
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { data, error } = await supabase
    .from("transaction_share_settlements")
    .delete()
    .eq("id", settlementId)
    .eq("user_id", user.id)
    .select("transaction_id, person_id, amount")
    .single();

  if (error || !data) {
    const errMsg = extractErrorReason(error, "Settlement not found.");
    return { ok: false, error: errMsg };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "person.share_settlement_deleted",
    entityType: "person",
    entityId: data.person_id,
    status: "succeeded",
    summary: `Removed ₹${Number(data.amount).toLocaleString("en-IN")} settlement entry`,
    details: { transaction_id: data.transaction_id, settlement_id: settlementId },
  });

  invalidatePeople(user.id, true);
  return { ok: true };
}

type NormalizedReturnAlloc = { personId: string; amount: number };

function normalizeReturnAllocations(
  allocations: { personId: string; amount: number }[] | undefined,
): NormalizedReturnAlloc[] {
  return (allocations ?? [])
    .map((a) => ({ personId: a.personId, amount: roundCurrency(a.amount) }))
    .filter((a) => a.amount > 0);
}

async function validateReturnContext(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  params: {
    transactionId: string;
    amount: number;
    allocations: NormalizedReturnAlloc[];
    excludeReturnId?: string;
  },
): Promise<{ ok: true; txTitle: string | null } | { ok: false; error: string }> {
  const [{ data: txRow }, { data: existingReturns }, { data: existingShares }] =
    await Promise.all([
      supabase
        .from("transactions")
        .select("id, kind, amount, title")
        .eq("id", params.transactionId)
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("transaction_returns")
        .select("id, amount, transaction_return_shares(person_id, amount)")
        .eq("user_id", userId)
        .eq("transaction_id", params.transactionId),
      supabase
        .from("transaction_people")
        .select("person_id, share_amount")
        .eq("user_id", userId)
        .eq("transaction_id", params.transactionId),
    ]);

  if (!txRow || txRow.kind !== "expense") {
    return { ok: false, error: "Expense not found." };
  }

  const otherReturns = (existingReturns ?? []).filter(
    (r) => r.id !== params.excludeReturnId,
  );
  const alreadyReturned = otherReturns.reduce(
    (s, r) => s + Number(r.amount),
    0,
  );
  const maxReturnable = roundCurrency(Number(txRow.amount) - alreadyReturned);
  if (params.amount > maxReturnable + 0.004) {
    return {
      ok: false,
      error: `Return exceeds refundable balance (₹${maxReturnable.toLocaleString("en-IN")}).`,
    };
  }

  const shareByPerson = new Map<string, number>();
  for (const sh of existingShares ?? []) {
    shareByPerson.set(sh.person_id, Number(sh.share_amount));
  }
  const returnedByPerson = new Map<string, number>();
  for (const r of otherReturns) {
    const rows =
      (r.transaction_return_shares as unknown as {
        person_id: string;
        amount: number | string;
      }[]) ?? [];
    for (const a of rows) {
      returnedByPerson.set(
        a.person_id,
        (returnedByPerson.get(a.person_id) ?? 0) + Number(a.amount),
      );
    }
  }

  for (const alloc of params.allocations) {
    const share = shareByPerson.get(alloc.personId);
    if (share === undefined) {
      return {
        ok: false,
        error: "Allocated person is not tagged on this expense.",
      };
    }
    const prevRet = returnedByPerson.get(alloc.personId) ?? 0;
    const personMax = roundCurrency(share - prevRet);
    if (alloc.amount > personMax + 0.004) {
      return {
        ok: false,
        error: `Allocated return exceeds person's remaining share (₹${personMax.toLocaleString("en-IN")}).`,
      };
    }
  }

  return { ok: true, txTitle: txRow.title };
}

/** Record a timestamped return/refund on an expense and optionally allocate it to tagged people. */
export async function recordReturnAction(
  input: RecordReturnInput,
): Promise<{
  ok: boolean;
  returnRecord?: TransactionReturn;
  error?: string;
}> {
  const parsed = recordReturnSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check return details.",
    };
  }

  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { transactionId, accountId, note } = parsed.data;
  const amount = roundCurrency(parsed.data.amount);
  const occurredAt = new Date(parsed.data.occurredAt).toISOString();
  const allocations = normalizeReturnAllocations(parsed.data.allocations);

  const check = await validateReturnContext(supabase, user.id, {
    transactionId,
    amount,
    allocations,
  });
  if (!check.ok) return { ok: false, error: check.error };

  const { data: insertedRet, error: retErr } = await supabase
    .from("transaction_returns")
    .insert({
      user_id: user.id,
      transaction_id: transactionId,
      account_id: accountId,
      amount,
      occurred_at: occurredAt,
      note: note?.trim() ? note.trim() : null,
    })
    .select("id, account_id, amount, occurred_at, note")
    .single();

  if (retErr || !insertedRet) {
    const errMsg = extractErrorReason(retErr, "Could not record return.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "transaction",
      entityId: transactionId,
      status: "failed",
      summary: "Failed to record return",
      details: { error: errMsg, ...extractErrorDetails(retErr) },
    });
    return { ok: false, error: errMsg };
  }

  if (allocations.length > 0) {
    const { error: allocErr } = await supabase
      .from("transaction_return_shares")
      .insert(
        allocations.map((a) => ({
          user_id: user.id,
          return_id: insertedRet.id,
          transaction_id: transactionId,
          person_id: a.personId,
          amount: a.amount,
        })),
      );

    if (allocErr) {
      await supabase
        .from("transaction_returns")
        .delete()
        .eq("id", insertedRet.id)
        .eq("user_id", user.id);
      const errMsg = extractErrorReason(allocErr, "Could not allocate return.");
      return { ok: false, error: errMsg };
    }
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "transaction.return_added",
    entityType: "transaction",
    entityId: transactionId,
    status: "succeeded",
    summary: `Recorded ₹${amount.toLocaleString("en-IN")} return${check.txTitle ? ` on ${check.txTitle}` : ""}`,
    details: {
      return_id: insertedRet.id,
      amount,
      account_id: accountId,
      occurred_at: insertedRet.occurred_at,
      note: insertedRet.note,
      allocations: allocations.map((a) => ({
        person_id: a.personId,
        amount: a.amount,
      })),
    },
  });

  invalidatePeople(user.id, true);
  return {
    ok: true,
    returnRecord: {
      id: insertedRet.id,
      account_id: insertedRet.account_id,
      amount: Number(insertedRet.amount),
      occurred_at: insertedRet.occurred_at,
      note: insertedRet.note,
      allocations: allocations.map((a) => ({
        person_id: a.personId,
        amount: a.amount,
      })),
    },
  };
}

/** Update an existing recorded return/refund entry and its share allocations. */
export async function updateReturnAction(
  input: UpdateReturnInput,
): Promise<{
  ok: boolean;
  returnRecord?: TransactionReturn;
  error?: string;
}> {
  const parsed = updateReturnSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check return details.",
    };
  }

  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { returnId, accountId, note } = parsed.data;
  const amount = roundCurrency(parsed.data.amount);
  const occurredAt = new Date(parsed.data.occurredAt).toISOString();
  const allocations = normalizeReturnAllocations(parsed.data.allocations);

  const { data: existingRet, error: existingErr } = await supabase
    .from("transaction_returns")
    .select(
      "id, transaction_id, account_id, amount, occurred_at, note, transaction_return_shares(person_id, amount)",
    )
    .eq("id", returnId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingErr || !existingRet) {
    return { ok: false, error: "Return record not found." };
  }

  const transactionId = existingRet.transaction_id;
  const check = await validateReturnContext(supabase, user.id, {
    transactionId,
    amount,
    allocations,
    excludeReturnId: returnId,
  });
  if (!check.ok) return { ok: false, error: check.error };

  const previousShares =
    (existingRet.transaction_return_shares as unknown as {
      person_id: string;
      amount: number | string;
    }[]) ?? [];

  const { data: updatedRet, error: updateErr } = await supabase
    .from("transaction_returns")
    .update({
      account_id: accountId,
      amount,
      occurred_at: occurredAt,
      note: note?.trim() ? note.trim() : null,
    })
    .eq("id", returnId)
    .eq("user_id", user.id)
    .select("id, account_id, amount, occurred_at, note")
    .single();

  if (updateErr || !updatedRet) {
    const errMsg = extractErrorReason(updateErr, "Could not update return.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "transaction",
      entityId: transactionId,
      status: "failed",
      summary: "Failed to update return",
      details: { return_id: returnId, error: errMsg, ...extractErrorDetails(updateErr) },
    });
    return { ok: false, error: errMsg };
  }

  const restoreReturnRow = async () => {
    await supabase
      .from("transaction_returns")
      .update({
        account_id: existingRet.account_id,
        amount: existingRet.amount,
        occurred_at: existingRet.occurred_at,
        note: existingRet.note,
      })
      .eq("id", returnId)
      .eq("user_id", user.id);
  };

  const { error: delSharesErr } = await supabase
    .from("transaction_return_shares")
    .delete()
    .eq("return_id", returnId)
    .eq("user_id", user.id);

  if (delSharesErr) {
    await restoreReturnRow();
    return {
      ok: false,
      error: extractErrorReason(delSharesErr, "Could not update return allocations."),
    };
  }

  if (allocations.length > 0) {
    const { error: allocErr } = await supabase
      .from("transaction_return_shares")
      .insert(
        allocations.map((a) => ({
          user_id: user.id,
          return_id: returnId,
          transaction_id: transactionId,
          person_id: a.personId,
          amount: a.amount,
        })),
      );

    if (allocErr) {
      await restoreReturnRow();
      if (previousShares.length > 0) {
        await supabase.from("transaction_return_shares").insert(
          previousShares.map((s) => ({
            user_id: user.id,
            return_id: returnId,
            transaction_id: transactionId,
            person_id: s.person_id,
            amount: Number(s.amount),
          })),
        );
      }
      return {
        ok: false,
        error: extractErrorReason(allocErr, "Could not allocate return."),
      };
    }
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "transaction.return_updated",
    entityType: "transaction",
    entityId: transactionId,
    status: "succeeded",
    summary: `Updated ₹${amount.toLocaleString("en-IN")} return${check.txTitle ? ` on ${check.txTitle}` : ""}`,
    details: {
      return_id: returnId,
      amount,
      previous_amount: Number(existingRet.amount),
      account_id: accountId,
      occurred_at: updatedRet.occurred_at,
      note: updatedRet.note,
      allocations: allocations.map((a) => ({
        person_id: a.personId,
        amount: a.amount,
      })),
    },
  });

  invalidatePeople(user.id, true);
  return {
    ok: true,
    returnRecord: {
      id: updatedRet.id,
      account_id: updatedRet.account_id,
      amount: Number(updatedRet.amount),
      occurred_at: updatedRet.occurred_at,
      note: updatedRet.note,
      allocations: allocations.map((a) => ({
        person_id: a.personId,
        amount: a.amount,
      })),
    },
  };
}

/** Delete a recorded return/refund entry (reverts account credit and share reductions). */
export async function deleteReturnAction(
  returnId: string,
): Promise<{ ok: boolean; error?: string }> {
  const { supabase, user } = await getUserClient();
  if (!user) return { ok: false, error: "You must be signed in." };

  const { data, error } = await supabase
    .from("transaction_returns")
    .delete()
    .eq("id", returnId)
    .eq("user_id", user.id)
    .select("transaction_id, amount")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: extractErrorReason(error, "Return record not found."),
    };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "transaction.return_deleted",
    entityType: "transaction",
    entityId: data.transaction_id,
    status: "succeeded",
    summary: `Removed ₹${Number(data.amount).toLocaleString("en-IN")} return entry`,
    details: { return_id: returnId, amount: Number(data.amount) },
  });

  invalidatePeople(user.id, true);
  return { ok: true };
}
