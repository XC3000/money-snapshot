"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { CategoryRecord } from "@/lib/types/finance";
import {
  createCategorySchema,
  updateProfileNameSchema,
  type CreateCategoryInput,
  type UpdateProfileNameInput,
} from "@/lib/validation/profile";

function revalidateAllRoutes() {
  revalidatePath("/dashboard");
  revalidatePath("/month");
  revalidatePath("/transactions");
  revalidatePath("/accounts");
  revalidatePath("/budgets");
  revalidatePath("/profile");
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
    return { ok: false, error: error.message };
  }

  revalidateAllRoutes();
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

  const { name, kind, color } = parsed.data;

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
      icon: "tag",
      color,
      is_default: false,
    })
    .select("id, name, kind, icon, color, is_default")
    .single();

  if (insertError || !inserted) {
    return {
      ok: false,
      error: insertError?.message ?? "Could not create category.",
    };
  }

  revalidateAllRoutes();
  return { ok: true, category: inserted };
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

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateAllRoutes();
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
