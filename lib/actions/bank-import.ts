"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import {
  formatTransactionSummary,
  recordActivityLog,
} from "@/lib/data/activity-log";
import { userTags } from "@/lib/data/cache-tags";
import { extractErrorDetails, extractErrorReason } from "@/lib/format/error";
import { CATEGORY_PALETTE } from "@/lib/format/icons";
import { createClient } from "@/lib/supabase/server";
import type { CategoryRecord, TransactionRecord } from "@/lib/types/finance";
import { saveTransactionSchema } from "@/lib/validation/transactions";

const fingerprintSchema = z
  .string()
  .regex(/^ba1-[0-9a-f]{14}$/, "Invalid alert fingerprint.");

const importEntrySchema = z.object({
  entry: saveTransactionSchema,
  /** Null when the user forces an import of a row flagged as already imported. */
  importFingerprint: fingerprintSchema.nullable(),
});

const importBankAlertsSchema = z
  .array(importEntrySchema)
  .min(1, "Select at least one alert to import.")
  .max(50, "You can import up to 50 alerts at a time.");

export type BankImportEntryInput = z.infer<typeof importEntrySchema>;

/** Index-aligned with the request entries. */
export type BankImportOutcome =
  | { status: "inserted"; transaction: TransactionRecord }
  | { status: "duplicate" };

export interface BankImportResult {
  ok: boolean;
  outcomes?: BankImportOutcome[];
  createdCategories?: CategoryRecord[];
  error?: string;
}

const TX_COLUMNS =
  "id, account_id, category_id, kind, amount, occurred_on, title, description, transfer_account_id, created_at, import_fingerprint";

async function getUserId(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return error || !userId ? null : userId;
}

/** Which of these alert fingerprints were already imported by the user. */
export async function checkImportedFingerprintsAction(
  fingerprints: string[],
): Promise<string[]> {
  const parsed = z.array(fingerprintSchema).max(200).safeParse(fingerprints);
  if (!parsed.success || parsed.data.length === 0) return [];

  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) return [];

  const { data, error } = await supabase
    .from("transactions")
    .select("import_fingerprint")
    .eq("user_id", userId)
    .in("import_fingerprint", parsed.data);

  if (error || !data) return [];
  return data
    .map((row) => row.import_fingerprint as string | null)
    .filter((fp): fp is string => Boolean(fp));
}

/**
 * Dedicated batch importer for parsed SMS/email alerts.
 * Runs completely independently from Quick Add (`saveTransactionAction`).
 *
 * - Rejects accounts the user doesn't own (RLS only checks `transactions.user_id`).
 * - Skips alerts whose fingerprint was already imported (unique index backs this).
 * - Removes categories it created if the transaction insert fails.
 */
export async function importBankAlertsAction(
  inputs: BankImportEntryInput[],
): Promise<BankImportResult> {
  const parsed = importBankAlertsSchema.safeParse(inputs);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check imported alert fields.",
    };
  }

  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) {
    return { ok: false, error: "You must be signed in." };
  }

  const items = parsed.data;

  try {

  // 1. Every account must belong to this user.
  const accountIds = [...new Set(items.map((i) => i.entry.accountId))];
  const { data: ownedAccounts, error: accError } = await supabase
    .from("accounts")
    .select("id")
    .eq("user_id", userId)
    .in("id", accountIds);
  if (accError) return { ok: false, error: accError.message };
  const owned = new Set((ownedAccounts ?? []).map((a) => a.id as string));
  if (accountIds.some((id) => !owned.has(id))) {
    return { ok: false, error: "One of the selected accounts wasn't found." };
  }

  // 2. Skip alerts already imported (and repeats within this batch).
  const fingerprints = items
    .map((i) => i.importFingerprint)
    .filter((fp): fp is string => Boolean(fp));
  const alreadyImported = new Set<string>();
  if (fingerprints.length > 0) {
    const { data: existing, error: fpError } = await supabase
      .from("transactions")
      .select("import_fingerprint")
      .eq("user_id", userId)
      .in("import_fingerprint", fingerprints);
    if (fpError) return { ok: false, error: fpError.message };
    for (const row of existing ?? []) {
      if (row.import_fingerprint) alreadyImported.add(row.import_fingerprint);
    }
  }

  const toInsertIdx: number[] = [];
  const batchSeen = new Set<string>();
  items.forEach((item, idx) => {
    const fp = item.importFingerprint;
    if (fp && (alreadyImported.has(fp) || batchSeen.has(fp))) return;
    if (fp) batchSeen.add(fp);
    toInsertIdx.push(idx);
  });

  if (toInsertIdx.length === 0) {
    return {
      ok: true,
      outcomes: items.map(() => ({ status: "duplicate" as const })),
      createdCategories: [],
    };
  }

  // 3. Resolve / create categories for the rows being inserted.
  const { data: existingCategories, error: catListError } = await supabase
    .from("categories")
    .select("id, name, kind, icon, color, is_default")
    .eq("user_id", userId);
  if (catListError) return { ok: false, error: catListError.message };

  const knownCategories: CategoryRecord[] = [...(existingCategories ?? [])];
  const createdCategories: CategoryRecord[] = [];

  async function rollbackCreatedCategories() {
    if (createdCategories.length === 0) return;
    await supabase
      .from("categories")
      .delete()
      .eq("user_id", userId!)
      .in(
        "id",
        createdCategories.map((c) => c.id),
      );
  }

  const rowsToInsert = [];
  for (const idx of toInsertIdx) {
    const { entry, importFingerprint } = items[idx];
    let resolvedCategoryId: string | null =
      entry.kind === "transfer" ? null : (entry.categoryId ?? null);

    const customName = entry.customCategoryName?.trim();
    if (entry.kind !== "transfer" && customName) {
      const catKind = entry.kind;
      const existing = knownCategories.find(
        (c) =>
          c.kind === catKind &&
          c.name.trim().toLowerCase() === customName.toLowerCase(),
      );
      if (existing) {
        resolvedCategoryId = existing.id;
      } else {
        const nextColor =
          CATEGORY_PALETTE[knownCategories.length % CATEGORY_PALETTE.length];
        const { data: insertedCat, error: catInsertError } = await supabase
          .from("categories")
          .insert({
            user_id: userId,
            name: customName,
            kind: catKind,
            icon: "tag",
            color: nextColor,
            is_default: false,
          })
          .select("id, name, kind, icon, color, is_default")
          .single();

        if (catInsertError || !insertedCat) {
          await rollbackCreatedCategories();
          return {
            ok: false,
            error:
              catInsertError?.message ??
              `Could not create category "${customName}".`,
          };
        }
        knownCategories.push(insertedCat);
        createdCategories.push(insertedCat);
        resolvedCategoryId = insertedCat.id;
      }
    }

    rowsToInsert.push({
      user_id: userId,
      account_id: entry.accountId,
      category_id: entry.kind === "transfer" ? null : resolvedCategoryId,
      kind: entry.kind,
      amount: Math.round(entry.amount * 100) / 100,
      occurred_on: entry.occurredOn,
      title: entry.title?.trim() ? entry.title.trim() : null,
      description: entry.description?.trim() ? entry.description.trim() : null,
      transfer_account_id:
        entry.kind === "transfer" ? (entry.transferAccountId ?? null) : null,
      import_fingerprint: importFingerprint,
    });
  }

  // 4. Insert. Postgres returns multi-row INSERT ... RETURNING in input order.
  const { data: insertedRows, error: insertError } = await supabase
    .from("transactions")
    .insert(rowsToInsert)
    .select(TX_COLUMNS);

  if (insertError || !insertedRows || insertedRows.length !== rowsToInsert.length) {
    await rollbackCreatedCategories();
    const errMsg =
      insertError?.code === "23505"
        ? "Some of these alerts were imported a moment ago. Refresh and try again."
        : (insertError?.message ?? "Could not import transactions.");
    await supabase.from("activity_logs").insert({
      user_id: userId,
      action: "mutation.failed",
      entity_type: "transaction",
      status: "failed",
      summary: `Failed to import ${rowsToInsert.length} bank alerts`,
      details: { error: errMsg, count: rowsToInsert.length, source: "bank_import" },
    });
    updateTag(userTags.activity(userId));
    return { ok: false, error: errMsg };
  }

  const saved: TransactionRecord[] = insertedRows.map((row) => ({
    id: row.id,
    account_id: row.account_id,
    category_id: row.category_id,
    kind: row.kind,
    amount: Number(row.amount),
    occurred_on: row.occurred_on,
    title: row.title,
    description: row.description,
    transfer_account_id: row.transfer_account_id,
    created_at: row.created_at,
  }));

  // 5. One bulk activity-log insert instead of one round trip per row.
  const { error: logError } = await supabase.from("activity_logs").insert(
    saved.map((tx) => ({
      user_id: userId,
      action: "transaction.created",
      entity_type: "transaction",
      entity_id: tx.id,
      status: "succeeded",
      summary: formatTransactionSummary("Imported", tx),
      details: {
        amount: tx.amount,
        kind: tx.kind,
        occurred_on: tx.occurred_on,
        title: tx.title,
        source: "bank_import",
      },
    })),
  );
  if (logError) {
    console.error("[activity_logs] bulk insert failed:", logError.message);
  }

  const outcomes: BankImportOutcome[] = items.map(() => ({
    status: "duplicate" as const,
  }));
  toInsertIdx.forEach((itemIdx, savedIdx) => {
    outcomes[itemIdx] = { status: "inserted", transaction: saved[savedIdx] };
  });

  updateTag(userTags.transactions(userId));
  updateTag(userTags.accounts(userId));
  updateTag(userTags.activity(userId));
  if (createdCategories.length > 0) {
    updateTag(userTags.categories(userId));
    updateTag(userTags.shell(userId));
  }

  return { ok: true, outcomes, createdCategories };
  } catch (err) {
    const errMsg = extractErrorReason(
      err,
      "Unexpected server error while importing bank alerts.",
    );
    await recordActivityLog(supabase, {
      userId,
      action: "mutation.failed",
      entityType: "transaction",
      status: "failed",
      summary: `Failed to import ${items.length} bank alerts`,
      details: {
        error: errMsg,
        ...extractErrorDetails(err),
        count: items.length,
        source: "bank_import",
        stage: "server_exception",
      },
    });
    return { ok: false, error: errMsg };
  }
}
