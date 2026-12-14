"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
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

async function applyAccountDefaultPreference(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  accountId: string,
  currentIsDefault: boolean,
  desiredIsDefault: boolean | undefined,
): Promise<{ ok: true; isDefault: boolean } | { ok: false; error: string }> {
  if (desiredIsDefault === undefined || desiredIsDefault === currentIsDefault) {
    return { ok: true, isDefault: currentIsDefault };
  }

  const { error } = await supabase.rpc("set_default_account", {
    p_account_id: desiredIsDefault ? accountId : null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true, isDefault: desiredIsDefault };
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
      .select("id, name, type, opening_balance, archived, is_default, created_at")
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

    const defaultRes = await applyAccountDefaultPreference(
      supabase,
      user.id,
      data.id,
      Boolean(data.is_default),
      parsed.data.isDefault,
    );
    if (!defaultRes.ok) {
      return { ok: false, error: defaultRes.error };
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
      details: {
        type: data.type,
        opening_balance: Number(data.opening_balance),
        is_default: defaultRes.isDefault,
      },
    });

    updateTag(userTags.accounts(user.id));
    updateTag(userTags.shell(user.id));

    return {
      ok: true,
      account: {
        ...data,
        opening_balance: Number(data.opening_balance),
        current_balance: Number(balRow?.current_balance ?? data.opening_balance),
        is_default: defaultRes.isDefault,
      },
    };
  }

  const { data, error } = await supabase
    .from("accounts")
    .insert({
      user_id: user.id,
      ...payload,
    })
    .select("id, name, type, opening_balance, archived, is_default, created_at")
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

  const defaultRes = await applyAccountDefaultPreference(
    supabase,
    user.id,
    data.id,
    Boolean(data.is_default),
    parsed.data.isDefault,
  );
  if (!defaultRes.ok) {
    updateTag(userTags.accounts(user.id));
    updateTag(userTags.shell(user.id));
    return { ok: false, error: defaultRes.error };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "account.created",
    entityType: "account",
    entityId: data.id,
    status: "succeeded",
    summary: `Created account ${data.name}`,
    details: {
      type: data.type,
      opening_balance: Number(data.opening_balance),
      is_default: defaultRes.isDefault,
    },
  });

  updateTag(userTags.accounts(user.id));
  updateTag(userTags.shell(user.id));

  return {
    ok: true,
    account: {
      ...data,
      opening_balance: Number(data.opening_balance),
      current_balance: Number(data.opening_balance),
      is_default: defaultRes.isDefault,
    },
  };
}

const accountIdSchema = z.string().uuid("Invalid account.");

export async function setDefaultAccountAction(
  accountId: string | null,
): Promise<{ ok: boolean; error?: string }> {
  if (accountId !== null) {
    const parsedId = accountIdSchema.safeParse(accountId);
    if (!parsedId.success) {
      return { ok: false, error: "Invalid account." };
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  let accountName: string | null = null;
  if (accountId !== null) {
    const { data: targetAcc } = await supabase
      .from("accounts")
      .select("name, archived")
      .eq("id", accountId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!targetAcc) {
      return { ok: false, error: "Account not found." };
    }
    if (targetAcc.archived) {
      return { ok: false, error: "Restore this account before setting it as default." };
    }
    accountName = targetAcc.name;
  }

  const { error } = await supabase.rpc("set_default_account", {
    p_account_id: accountId,
  });

  if (error) {
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "account",
      entityId: accountId,
      status: "failed",
      summary: accountName
        ? `Failed to set ${accountName} as default account`
        : "Failed to clear default account",
      details: { error: error.message },
    });
    return { ok: false, error: error.message };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: accountId ? "account.default_set" : "account.default_cleared",
    entityType: "account",
    entityId: accountId,
    status: "succeeded",
    summary: accountName
      ? `Set ${accountName} as default account`
      : "Cleared default account",
  });

  updateTag(userTags.accounts(user.id));
  updateTag(userTags.shell(user.id));

  return { ok: true };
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

  const updatePayload = archived
    ? { archived: true, is_default: false }
    : { archived: false };

  const { error } = await supabase
    .from("accounts")
    .update(updatePayload)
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
