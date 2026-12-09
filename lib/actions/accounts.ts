"use server";

import { updateTag } from "next/cache";
import { recordActivityLog } from "@/lib/data/activity-log";
import { userTags } from "@/lib/data/cache-tags";
import { createClient } from "@/lib/supabase/server";
import type { AccountRecord } from "@/lib/types/finance";
import {
  saveAccountSchema,
  type SaveAccountInput,
} from "@/lib/validation/accounts";

export interface SaveAccountResult {
  ok: boolean;
  account?: AccountRecord;
  error?: string;
}

export async function saveAccountAction(
  input: SaveAccountInput,
): Promise<SaveAccountResult> {
  const parsed = saveAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check account details.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  const payload = {
    name: parsed.data.name,
    type: parsed.data.type,
    opening_balance: Math.round(parsed.data.openingBalance * 100) / 100,
  };

  if (parsed.data.id) {
    const { data, error } = await supabase
      .from("accounts")
      .update(payload)
      .eq("id", parsed.data.id)
      .eq("user_id", user.id)
      .select("id, name, type, opening_balance, archived, created_at")
      .single();

    if (error || !data) {
      const errMsg = error?.message ?? "Could not update account.";
      await recordActivityLog(supabase, {
        userId: user.id,
        action: "mutation.failed",
        entityType: "account",
        entityId: parsed.data.id,
        status: "failed",
        summary: `Failed to update account ${parsed.data.name}`,
        details: { error: errMsg, type: parsed.data.type },
      });
      return { ok: false, error: errMsg };
    }

    const { data: balRow } = await supabase
      .from("account_balances")
      .select("current_balance")
      .eq("id", data.id)
      .maybeSingle();

    await recordActivityLog(supabase, {
      userId: user.id,
      action: "account.updated",
      entityType: "account",
      entityId: data.id,
      status: "succeeded",
      summary: `Updated account ${data.name}`,
      details: { type: data.type, opening_balance: Number(data.opening_balance) },
    });

    updateTag(userTags.accounts(user.id));
    updateTag(userTags.shell(user.id));

    return {
      ok: true,
      account: {
        ...data,
        opening_balance: Number(data.opening_balance),
        current_balance: Number(balRow?.current_balance ?? data.opening_balance),
      },
    };
  }

  const { data, error } = await supabase
    .from("accounts")
    .insert({
      user_id: user.id,
      ...payload,
    })
    .select("id, name, type, opening_balance, archived, created_at")
    .single();

  if (error || !data) {
    const errMsg = error?.message ?? "Could not create account.";
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "account",
      status: "failed",
      summary: `Failed to create account ${parsed.data.name}`,
      details: { error: errMsg, type: parsed.data.type },
    });
    return { ok: false, error: errMsg };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "account.created",
    entityType: "account",
    entityId: data.id,
    status: "succeeded",
    summary: `Created account ${data.name}`,
    details: { type: data.type, opening_balance: Number(data.opening_balance) },
  });

  updateTag(userTags.accounts(user.id));
  updateTag(userTags.shell(user.id));

  return {
    ok: true,
    account: {
      ...data,
      opening_balance: Number(data.opening_balance),
      current_balance: Number(data.opening_balance),
    },
  };
}

export async function toggleArchiveAccountAction(
  accountId: string,
  archived: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  const { data: targetAcc } = await supabase
    .from("accounts")
    .select("name")
    .eq("id", accountId)
    .eq("user_id", user.id)
    .maybeSingle();

  const { error } = await supabase
    .from("accounts")
    .update({ archived })
    .eq("id", accountId)
    .eq("user_id", user.id);

  if (error) {
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "account",
      entityId: accountId,
      status: "failed",
      summary: `Failed to ${archived ? "archive" : "restore"} account ${targetAcc?.name ?? ""}`.trim(),
      details: { error: error.message },
    });
    return { ok: false, error: error.message };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: archived ? "account.archived" : "account.restored",
    entityType: "account",
    entityId: accountId,
    status: "succeeded",
    summary: `${archived ? "Archived" : "Restored"} account ${targetAcc?.name ?? ""}`.trim(),
  });

  updateTag(userTags.accounts(user.id));
  updateTag(userTags.shell(user.id));

  return { ok: true };
}
