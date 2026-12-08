"use server";

import { updateTag } from "next/cache";
import { userTags } from "@/lib/data/cache-tags";
import { CATEGORY_PALETTE } from "@/lib/format/icons";
import { createClient } from "@/lib/supabase/server";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import {
  saveTransactionSchema,
  updateTransactionCategorySchema,
  type SaveTransactionInput,
  type UpdateTransactionCategoryInput,
} from "@/lib/validation/transactions";

export interface SaveTransactionResult {
  ok: boolean;
  transaction?: TransactionRecord;
  createdCategory?: CategoryRecord | null;
  error?: string;
}

function invalidateTransactionCaches(
  userId: string,
  includeCategories = false,
) {
  updateTag(userTags.transactions(userId));
  updateTag(userTags.accounts(userId));
  if (includeCategories) {
    updateTag(userTags.categories(userId));
    updateTag(userTags.shell(userId));
  }
}

export async function saveTransactionAction(
  input: SaveTransactionInput,
): Promise<SaveTransactionResult> {
  const parsed = saveTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check transaction fields.",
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

  const data = parsed.data;
  let resolvedCategoryId: string | null = null;
  let createdCategory: CategoryRecord | null = null;

  if (data.kind !== "transfer") {
    const resolved = await resolveOrCreateCategory(
      supabase,
      user.id,
      data.kind,
      data.categoryId ?? null,
      data.customCategoryName,
    );
    if (!resolved.ok) {
      return { ok: false, error: resolved.error };
    }
    resolvedCategoryId = resolved.categoryId;
    createdCategory = resolved.createdCategory;
  }

  const rowPayload = {
    account_id: data.accountId,
    category_id: data.kind === "transfer" ? null : resolvedCategoryId,
    kind: data.kind,
    amount: Math.round(data.amount * 100) / 100,
    occurred_on: data.occurredOn,
    title: data.title?.trim() ? data.title.trim() : null,
    description: data.description?.trim() ? data.description.trim() : null,
    transfer_account_id:
      data.kind === "transfer" ? (data.transferAccountId ?? null) : null,
  };

  if (data.id) {
    const { data: updated, error } = await supabase
      .from("transactions")
      .update(rowPayload)
      .eq("id", data.id)
      .eq("user_id", user.id)
      .select(
        "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
      )
      .single();

    if (error || !updated) {
      return {
        ok: false,
        error: error?.message ?? "Could not update transaction.",
      };
    }

    invalidateTransactionCaches(user.id, Boolean(createdCategory));
    return {
      ok: true,
      transaction: { ...updated, amount: Number(updated.amount) },
      createdCategory,
    };
  }

  const { data: inserted, error } = await supabase
    .from("transactions")
    .insert({
      user_id: user.id,
      ...rowPayload,
    })
    .select(
      "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
    )
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      error: error?.message ?? "Could not save transaction.",
    };
  }

  invalidateTransactionCaches(user.id, Boolean(createdCategory));
  return {
    ok: true,
    transaction: { ...inserted, amount: Number(inserted.amount) },
    createdCategory,
  };
}

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

async function resolveOrCreateCategory(
  supabase: SupabaseServerClient,
  userId: string,
  categoryKind: "income" | "expense",
  categoryId: string | null,
  customCategoryName?: string,
): Promise<
  | {
      ok: true;
      categoryId: string | null;
      createdCategory: CategoryRecord | null;
    }
  | { ok: false; error: string }
> {
  const customName = customCategoryName?.trim();
  if (!customName) {
    if (!categoryId) {
      return { ok: false, error: "Pick a category or enter a new one." };
    }
    const { data: owned, error: lookupError } = await supabase
      .from("categories")
      .select("id")
      .eq("id", categoryId)
      .eq("user_id", userId)
      .eq("kind", categoryKind)
      .maybeSingle();

    if (lookupError || !owned) {
      return {
        ok: false,
        error: lookupError?.message ?? "Selected category not found.",
      };
    }

    return { ok: true, categoryId: owned.id, createdCategory: null };
  }

  const { data: existingCategories, error: catListError } = await supabase
    .from("categories")
    .select("id, name, kind, icon, color, is_default")
    .eq("user_id", userId)
    .eq("kind", categoryKind);

  if (catListError) {
    return { ok: false, error: catListError.message };
  }

  const match = (existingCategories ?? []).find(
    (c) => c.name.trim().toLowerCase() === customName.toLowerCase(),
  );
  if (match) {
    return { ok: true, categoryId: match.id, createdCategory: null };
  }

  const nextColor =
    CATEGORY_PALETTE[
      (existingCategories?.length ?? 0) % CATEGORY_PALETTE.length
    ];
  const { data: insertedCat, error: catInsertError } = await supabase
    .from("categories")
    .insert({
      user_id: userId,
      name: customName,
      kind: categoryKind,
      icon: "tag",
      color: nextColor,
      is_default: false,
    })
    .select("id, name, kind, icon, color, is_default")
    .single();

  if (catInsertError || !insertedCat) {
    return {
      ok: false,
      error: catInsertError?.message ?? "Could not create category.",
    };
  }

  return {
    ok: true,
    categoryId: insertedCat.id,
    createdCategory: insertedCat,
  };
}

/** Reassign (and optionally auto-create) a transaction's category tag. */
export async function updateTransactionCategoryAction(
  input: UpdateTransactionCategoryInput,
): Promise<SaveTransactionResult> {
  const parsed = updateTransactionCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check category selection.",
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

  const { data: existing, error: fetchError } = await supabase
    .from("transactions")
    .select("id, kind")
    .eq("id", parsed.data.transactionId)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !existing) {
    return {
      ok: false,
      error: fetchError?.message ?? "Transaction not found.",
    };
  }

  if (existing.kind === "transfer") {
    return {
      ok: false,
      error: "Transfers do not use categories.",
    };
  }

  const resolved = await resolveOrCreateCategory(
    supabase,
    user.id,
    existing.kind,
    parsed.data.categoryId ?? null,
    parsed.data.customCategoryName,
  );
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }

  const { data: updated, error: updateError } = await supabase
    .from("transactions")
    .update({ category_id: resolved.categoryId })
    .eq("id", existing.id)
    .eq("user_id", user.id)
    .select(
      "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
    )
    .single();

  if (updateError || !updated) {
    return {
      ok: false,
      error: updateError?.message ?? "Could not update category.",
    };
  }

  invalidateTransactionCaches(user.id, Boolean(resolved.createdCategory));
  return {
    ok: true,
    transaction: { ...updated, amount: Number(updated.amount) },
    createdCategory: resolved.createdCategory,
  };
}

export async function deleteTransactionAction(
  transactionId: string,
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
    .from("transactions")
    .delete()
    .eq("id", transactionId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  invalidateTransactionCaches(user.id);
  return { ok: true };
}

export async function restoreTransactionAction(
  tx: TransactionRecord,
): Promise<{ ok: boolean; transaction?: TransactionRecord; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  const { data: inserted, error } = await supabase
    .from("transactions")
    .insert({
      id: tx.id,
      user_id: user.id,
      account_id: tx.account_id,
      category_id: tx.category_id,
      kind: tx.kind,
      amount: tx.amount,
      occurred_on: tx.occurred_on,
      title: tx.title,
      description: tx.description,
      transfer_account_id: tx.transfer_account_id,
    })
    .select(
      "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at",
    )
    .single();

  if (error || !inserted) {
    return {
      ok: false,
      error: error?.message ?? "Could not restore transaction.",
    };
  }

  invalidateTransactionCaches(user.id);
  return {
    ok: true,
    transaction: { ...inserted, amount: Number(inserted.amount) },
  };
}
