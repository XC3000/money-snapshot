"use server";

import { revalidatePath } from "next/cache";
import { CATEGORY_PALETTE } from "@/lib/format/icons";
import { createClient } from "@/lib/supabase/server";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import {
  saveTransactionSchema,
  type SaveTransactionInput,
} from "@/lib/validation/transactions";

export interface SaveTransactionResult {
  ok: boolean;
  transaction?: TransactionRecord;
  createdCategory?: CategoryRecord | null;
  error?: string;
}

function revalidateFinanceRoutes() {
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/month");
  revalidatePath("/budgets");
  revalidatePath("/profile");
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
  let resolvedCategoryId: string | null =
    data.kind === "transfer" ? null : (data.categoryId ?? null);
  let createdCategory: CategoryRecord | null = null;

  const customName = data.customCategoryName?.trim();
  if (data.kind !== "transfer" && customName) {
    const categoryKind = data.kind;
    const { data: existingCategories, error: catListError } = await supabase
      .from("categories")
      .select("id, name, kind, icon, color, is_default")
      .eq("user_id", user.id)
      .eq("kind", categoryKind);

    if (catListError) {
      return { ok: false, error: catListError.message };
    }

    const match = (existingCategories ?? []).find(
      (c) => c.name.trim().toLowerCase() === customName.toLowerCase(),
    );

    if (match) {
      resolvedCategoryId = match.id;
    } else {
      const nextColor =
        CATEGORY_PALETTE[
          (existingCategories?.length ?? 0) % CATEGORY_PALETTE.length
        ];
      const { data: insertedCat, error: catInsertError } = await supabase
        .from("categories")
        .insert({
          user_id: user.id,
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

      resolvedCategoryId = insertedCat.id;
      createdCategory = insertedCat;
    }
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

    revalidateFinanceRoutes();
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

  revalidateFinanceRoutes();
  return {
    ok: true,
    transaction: { ...inserted, amount: Number(inserted.amount) },
    createdCategory,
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

  revalidateFinanceRoutes();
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

  revalidateFinanceRoutes();
  return {
    ok: true,
    transaction: { ...inserted, amount: Number(inserted.amount) },
  };
}
