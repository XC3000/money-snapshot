"use server";

import { updateTag } from "next/cache";
import { recordActivityLog } from "@/lib/data/activity-log";
import { userTags } from "@/lib/data/cache-tags";
import { createClient } from "@/lib/supabase/server";
import type { CategoryRecord } from "@/lib/types/finance";
import {
  createCategorySchema,
  updateCategorySchema,
  updateProfileNameSchema,
  type CreateCategoryInput,
  type UpdateCategoryInput,
  type UpdateProfileNameInput,
} from "@/lib/validation/profile";

function invalidateCategoryAndProfile(userId: string, includeCategories = true) {
  updateTag(userTags.profile(userId));
  updateTag(userTags.shell(userId));
  if (includeCategories) {
    updateTag(userTags.categories(userId));
  }
}

export async function updateProfileNameAction(
  input: UpdateProfileNameInput,
): Promise<{ ok: boolean; displayName?: string; error?: string }> {
  const parsed = updateProfileNameSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Enter a valid name.",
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

  const cleanName = parsed.data.displayName;
  const { error } = await supabase
    .from("profiles")
    .upsert(
      { user_id: user.id, display_name: cleanName },
      { onConflict: "user_id" },
    );

  if (error) {
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "profile",
      entityId: user.id,
      status: "failed",
      summary: "Failed to update display name",
      details: { error: error.message },
    });
    return { ok: false, error: error.message };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "profile.updated",
    entityType: "profile",
    entityId: user.id,
    status: "succeeded",
    summary: `Updated display name to ${cleanName}`,
  });

  invalidateCategoryAndProfile(user.id, false);
  return { ok: true, displayName: cleanName };
}

export async function createCategoryAction(
  input: CreateCategoryInput,
): Promise<{ ok: boolean; category?: CategoryRecord; error?: string }> {
  const parsed = createCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check category details.",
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

  const { name, kind, color, icon } = parsed.data;

  const { data: existing, error: listError } = await supabase
    .from("categories")
    .select("id, name")
    .eq("user_id", user.id)
    .eq("kind", kind);

  if (listError) {
    return { ok: false, error: listError.message };
  }

  const duplicate = (existing ?? []).find(
    (c) => c.name.trim().toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) {
    return {
      ok: false,
      error: `"${duplicate.name}" already exists in ${kind} categories.`,
    };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("categories")
    .insert({
      user_id: user.id,
      name,
      kind,
      icon,
      color,
      is_default: false,
    })
    .select("id, name, kind, icon, color, is_default")
    .single();

  if (insertError || !inserted) {
    const errMsg = insertError?.message ?? "Could not create category.";
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "category",
      status: "failed",
      summary: `Failed to create ${kind} category "${name}"`,
      details: { error: errMsg, kind },
    });
    return {
      ok: false,
      error: errMsg,
    };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "category.created",
    entityType: "category",
    entityId: inserted.id,
    status: "succeeded",
    summary: `Added ${inserted.kind} category "${inserted.name}"`,
    details: { kind: inserted.kind, icon: inserted.icon, color: inserted.color },
  });

  invalidateCategoryAndProfile(user.id);
  return { ok: true, category: inserted };
}

export async function updateCategoryAction(
  input: UpdateCategoryInput,
): Promise<{ ok: boolean; category?: CategoryRecord; error?: string }> {
  const parsed = updateCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check category details.",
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

  const { id, name, kind, color, icon } = parsed.data;

  const { data: target, error: targetError } = await supabase
    .from("categories")
    .select("id, kind")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (targetError || !target) {
    return {
      ok: false,
      error: targetError?.message ?? "Category not found.",
    };
  }

  const nextKind = kind ?? target.kind;

  if (nextKind !== target.kind) {
    const [txCountRes, budgetCountRes] = await Promise.all([
      supabase
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("category_id", id),
      supabase
        .from("budgets")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("category_id", id),
    ]);

    const linkedCount =
      (txCountRes.count ?? 0) + (budgetCountRes.count ?? 0);
    if (linkedCount > 0) {
      return {
        ok: false,
        error:
          "Cannot change category type while transactions or budgets use it.",
      };
    }
  }

  const { data: siblings, error: siblingsError } = await supabase
    .from("categories")
    .select("id, name")
    .eq("user_id", user.id)
    .eq("kind", nextKind);

  if (siblingsError) {
    return { ok: false, error: siblingsError.message };
  }

  const duplicate = (siblings ?? []).find(
    (c) =>
      c.id !== id && c.name.trim().toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) {
    return {
      ok: false,
      error: `"${duplicate.name}" already exists in ${nextKind} categories.`,
    };
  }

  const { data: updated, error: updateError } = await supabase
    .from("categories")
    .update({ name, kind: nextKind, color, icon })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id, name, kind, icon, color, is_default")
    .single();

  if (updateError || !updated) {
    const errMsg = updateError?.message ?? "Could not update category.";
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "category",
      entityId: id,
      status: "failed",
      summary: `Failed to update category "${name}"`,
      details: { error: errMsg, kind: nextKind },
    });
    return {
      ok: false,
      error: errMsg,
    };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "category.updated",
    entityType: "category",
    entityId: updated.id,
    status: "succeeded",
    summary: `Updated category "${updated.name}" (${updated.kind})`,
    details: { kind: updated.kind, icon: updated.icon, color: updated.color },
  });

  invalidateCategoryAndProfile(user.id);
  return { ok: true, category: updated };
}

export async function deleteCategoryAction(
  categoryId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!categoryId) {
    return { ok: false, error: "Missing category ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  const [txCountRes, budgetCountRes] = await Promise.all([
    supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("category_id", categoryId),
    supabase
      .from("budgets")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("category_id", categoryId),
  ]);

  if (txCountRes.error || budgetCountRes.error) {
    return {
      ok: false,
      error:
        txCountRes.error?.message ??
        budgetCountRes.error?.message ??
        "Could not verify category usage.",
    };
  }

  const linkedCount =
    (txCountRes.count ?? 0) + (budgetCountRes.count ?? 0);
  if (linkedCount > 0) {
    return {
      ok: false,
      error: `Cannot delete this category because it has ${linkedCount} linked ${linkedCount === 1 ? "item" : "items"}.`,
    };
  }

  const { data: snapshot } = await supabase
    .from("categories")
    .select("name, kind")
    .eq("id", categoryId)
    .eq("user_id", user.id)
    .maybeSingle();

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .eq("user_id", user.id);

  if (error) {
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "category",
      entityId: categoryId,
      status: "failed",
      summary: snapshot
        ? `Failed to delete category "${snapshot.name}"`
        : "Failed to delete category",
      details: { error: error.message },
    });
    return { ok: false, error: error.message };
  }

  await recordActivityLog(supabase, {
    userId: user.id,
    action: "category.deleted",
    entityType: "category",
    entityId: categoryId,
    status: "succeeded",
    summary: snapshot
      ? `Deleted ${snapshot.kind} category "${snapshot.name}"`
      : "Deleted category",
  });

  invalidateCategoryAndProfile(user.id);
  return { ok: true };
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function exportTransactionsCsvAction(): Promise<{
  ok: boolean;
  csv?: string;
  filename?: string;
  count?: number;
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  const [txRes, accRes, catRes] = await Promise.all([
    supabase
      .from("transactions")
      .select(
        "occurred_on, kind, amount, category_id, account_id, transfer_account_id, title, description, created_at",
      )
      .eq("user_id", user.id)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("accounts").select("id, name").eq("user_id", user.id),
    supabase.from("categories").select("id, name").eq("user_id", user.id),
  ]);

  if (txRes.error) {
    return { ok: false, error: txRes.error.message };
  }

  const accountNames = new Map((accRes.data ?? []).map((a) => [a.id, a.name]));
  const categoryNames = new Map((catRes.data ?? []).map((c) => [c.id, c.name]));

  const header = [
    "Date",
    "Type",
    "Amount",
    "Category",
    "Account",
    "To Account",
    "Title",
    "Description",
  ].join(",");

  const rows = (txRes.data ?? []).map((tx) => {
    const categoryName =
      tx.kind === "transfer"
        ? "Transfer"
        : tx.category_id
          ? (categoryNames.get(tx.category_id) ?? "Uncategorised")
          : "Uncategorised";
    const accountName = accountNames.get(tx.account_id) ?? "";
    const toAccountName = tx.transfer_account_id
      ? (accountNames.get(tx.transfer_account_id) ?? "")
      : "";

    return [
      escapeCsvCell(tx.occurred_on),
      escapeCsvCell(tx.kind),
      escapeCsvCell(Number(tx.amount).toFixed(2)),
      escapeCsvCell(categoryName),
      escapeCsvCell(accountName),
      escapeCsvCell(toAccountName),
      escapeCsvCell(tx.title ?? ""),
      escapeCsvCell(tx.description ?? ""),
    ].join(",");
  });

  const today = new Date().toISOString().slice(0, 10);
  return {
    ok: true,
    csv: [header, ...rows].join("\n"),
    filename: `paisa-transactions-${today}.csv`,
    count: rows.length,
  };
}
