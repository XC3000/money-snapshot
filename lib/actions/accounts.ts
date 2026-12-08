"use server";

import { revalidatePath } from "next/cache";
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
      return { ok: false, error: error?.message ?? "Could not update account." };
    }

    const { data: balRow } = await supabase
      .from("account_balances")
      .select("current_balance")
      .eq("id", data.id)
      .maybeSingle();

    revalidatePath("/accounts");
    revalidatePath("/dashboard");
    revalidatePath("/transactions");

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
    return { ok: false, error: error?.message ?? "Could not create account." };
  }

  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  revalidatePath("/transactions");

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

  const { error } = await supabase
    .from("accounts")
    .update({ archived })
    .eq("id", accountId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  revalidatePath("/transactions");

  return { ok: true };
}
