"use server";

import {
  normalizeTransactionRow,
  TRANSACTION_SELECT,
} from "@/lib/data/transaction-select";
import { updateTag } from "next/cache";
import {
  formatTransactionSummary,
  recordActivityLog,
} from "@/lib/data/activity-log";
import { userTags } from "@/lib/data/cache-tags";
import { extractErrorDetails, extractErrorReason } from "@/lib/format/error";
import { CATEGORY_PALETTE } from "@/lib/format/icons";
import { createClient } from "@/lib/supabase/server";
import type {
  CategoryRecord,
  TransactionKind,
  TransactionRecord,
  TransactionShare,
} from "@/lib/types/finance";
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
  /** Set when the transaction saved but tagging people failed. */
  sharesError?: string;
}

function invalidateTransactionCaches(
  userId: string,
  includeCategories = false,
) {
  updateTag(userTags.transactions(userId));
  updateTag(userTags.people(userId));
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
  const fallbackSummary = formatTransactionSummary(
    data.id ? "Failed to update" : "Failed to add",
    {
      kind: data.kind,
      amount: data.amount,
      title: data.title,
      occurred_on: data.occurredOn,
    },
  );

  try {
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
        await recordActivityLog(supabase, {
          userId: user.id,
          action: "mutation.failed",
          entityType: "transaction",
          entityId: data.id ?? null,
          status: "failed",
          summary: fallbackSummary,
          details: {
            error: resolved.error,
            amount: data.amount,
            kind: data.kind,
            occurred_on: data.occurredOn,
            stage: "category_resolution",
            ...(data.clientRequestId
              ? { client_request_id: data.clientRequestId }
              : {}),
            retry_payload: data,
          },
        });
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
          TRANSACTION_SELECT,
        )
        .single();

      if (error || !updated) {
        const errMsg = extractErrorReason(error, "Could not update transaction.");
        await recordActivityLog(supabase, {
          userId: user.id,
          action: "mutation.failed",
          entityType: "transaction",
          entityId: data.id,
          status: "failed",
          summary: formatTransactionSummary("Failed to update", rowPayload),
          details: {
            error: errMsg,
            ...extractErrorDetails(error),
            amount: rowPayload.amount,
            kind: rowPayload.kind,
            occurred_on: rowPayload.occurred_on,
            stage: "db_update",
            retry_payload: data,
          },
        });
        return {
          ok: false,
          error: errMsg,
        };
      }

      const sharesResult = await applyTransactionShares(
        supabase,
        updated.id,
        rowPayload.kind,
        data.shares,
      );

      await recordActivityLog(supabase, {
        userId: user.id,
        action: "transaction.updated",
        entityType: "transaction",
        entityId: updated.id,
        status: "succeeded",
        summary: formatTransactionSummary("Updated", {
          ...rowPayload,
          amount: Number(updated.amount),
        }),
        details: {
          amount: Number(updated.amount),
          kind: updated.kind,
          occurred_on: updated.occurred_on,
          title: updated.title,
          created_category: createdCategory?.name ?? null,
          ...(sharesResult.error ? { shares_error: sharesResult.error } : {}),
        },
      });

      if (sharesResult.error) {
        await recordActivityLog(supabase, {
          userId: user.id,
          action: "mutation.failed",
          entityType: "transaction",
          entityId: updated.id,
          status: "failed",
          summary: formatTransactionSummary("Failed to tag people on", {
            ...rowPayload,
            amount: Number(updated.amount),
          }),
          details: {
            error: sharesResult.error,
            amount: Number(updated.amount),
            kind: updated.kind,
            occurred_on: updated.occurred_on,
            stage: "shares_rpc",
          },
        });
      }

      invalidateTransactionCaches(user.id, Boolean(createdCategory));
      const updatedTx = normalizeTransactionRow(updated);
      return {
        ok: true,
        transaction: sharesResult.shares
          ? { ...updatedTx, shares: sharesResult.shares }
          : updatedTx,
        createdCategory,
        sharesError: sharesResult.error,
      };
    }

    const { data: inserted, error } = await supabase
      .from("transactions")
      .insert({
        user_id: user.id,
        ...rowPayload,
        ...(data.clientRequestId
          ? { client_request_id: data.clientRequestId }
          : {}),
      })
      .select(
        TRANSACTION_SELECT,
      )
      .single();

    if (error?.code === "23505" && data.clientRequestId) {
      const { data: existingByRequest } = await supabase
        .from("transactions")
        .select(TRANSACTION_SELECT)
        .eq("user_id", user.id)
        .eq("client_request_id", data.clientRequestId)
        .maybeSingle();

      if (existingByRequest) {
        const existingTx = normalizeTransactionRow(existingByRequest);
        let sharesError: string | undefined;
        let finalTx = existingTx;
        if (
          (existingTx.shares?.length ?? 0) === 0 &&
          (data.shares?.length ?? 0) > 0
        ) {
          const sharesResult = await applyTransactionShares(
            supabase,
            existingTx.id,
            existingTx.kind,
            data.shares,
          );
          sharesError = sharesResult.error;
          if (sharesResult.shares) {
            finalTx = { ...existingTx, shares: sharesResult.shares };
          }
        }
        invalidateTransactionCaches(user.id, true);
        return {
          ok: true,
          transaction: finalTx,
          createdCategory,
          sharesError,
        };
      }
    }

    if (error || !inserted) {
      const errMsg = extractErrorReason(error, "Could not save transaction.");
      await recordActivityLog(supabase, {
        userId: user.id,
        action: "mutation.failed",
        entityType: "transaction",
        status: "failed",
        summary: formatTransactionSummary("Failed to add", rowPayload),
        details: {
          error: errMsg,
          ...extractErrorDetails(error),
          amount: rowPayload.amount,
          kind: rowPayload.kind,
          occurred_on: rowPayload.occurred_on,
          stage: "db_insert",
          ...(data.clientRequestId
            ? { client_request_id: data.clientRequestId }
            : {}),
          retry_payload: data,
        },
      });
      return {
        ok: false,
        error: errMsg,
      };
    }

    const sharesResult = await applyTransactionShares(
      supabase,
      inserted.id,
      rowPayload.kind,
      data.shares,
    );

    await recordActivityLog(supabase, {
      userId: user.id,
      action: "transaction.created",
      entityType: "transaction",
      entityId: inserted.id,
      status: "succeeded",
      summary: formatTransactionSummary("Added", {
        ...rowPayload,
        amount: Number(inserted.amount),
      }),
      details: {
        amount: Number(inserted.amount),
        kind: inserted.kind,
        occurred_on: inserted.occurred_on,
        title: inserted.title,
        created_category: createdCategory?.name ?? null,
        ...(data.clientRequestId
          ? { client_request_id: data.clientRequestId }
          : {}),
        ...(sharesResult.error ? { shares_error: sharesResult.error } : {}),
      },
    });

    if (sharesResult.error) {
      await recordActivityLog(supabase, {
        userId: user.id,
        action: "mutation.failed",
        entityType: "transaction",
        entityId: inserted.id,
        status: "failed",
        summary: formatTransactionSummary("Failed to tag people on", {
          ...rowPayload,
          amount: Number(inserted.amount),
        }),
        details: {
          error: sharesResult.error,
          amount: Number(inserted.amount),
          kind: inserted.kind,
          occurred_on: inserted.occurred_on,
          stage: "shares_rpc",
        },
      });
    }

    invalidateTransactionCaches(user.id, Boolean(createdCategory));
    const insertedTx = normalizeTransactionRow(inserted);
    return {
      ok: true,
      transaction: sharesResult.shares
        ? { ...insertedTx, shares: sharesResult.shares }
        : insertedTx,
      createdCategory,
      sharesError: sharesResult.error,
    };
  } catch (err) {
    const errMsg = extractErrorReason(err, "Unexpected server error while saving transaction.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "transaction",
      entityId: data.id ?? null,
      status: "failed",
      summary: fallbackSummary,
      details: {
        error: errMsg,
        ...extractErrorDetails(err),
        amount: data.amount,
        kind: data.kind,
        occurred_on: data.occurredOn,
        stage: "server_exception",
        ...(data.clientRequestId
          ? { client_request_id: data.clientRequestId }
          : {}),
        retry_payload: data,
      },
    });
    return { ok: false, error: errMsg };
  }
}

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Replace a transaction's tagged people + shares atomically via the
 * `set_transaction_shares` RPC. `undefined` shares leaves tags untouched
 * (e.g. SMS import); an empty array clears them. Non-expenses have their
 * shares cleared by a DB trigger.
 */
async function applyTransactionShares(
  supabase: SupabaseServerClient,
  transactionId: string,
  kind: TransactionKind,
  shares: SaveTransactionInput["shares"],
): Promise<{ shares?: TransactionShare[]; error?: string }> {
  if (shares === undefined || kind !== "expense") return {};

  const { error } = await supabase.rpc("set_transaction_shares", {
    p_transaction_id: transactionId,
    p_shares: shares.map((s) => ({
      person_id: s.personId,
      share_amount: Math.round(s.shareAmount * 100) / 100,
    })),
  });

  const { data: rows } = await supabase
    .from("transaction_people")
    .select("person_id, share_amount, settled_at")
    .eq("transaction_id", transactionId);

  const current: TransactionShare[] = (rows ?? []).map((r) => ({
    person_id: r.person_id as string,
    share_amount: Number(r.share_amount),
    settled_at: (r.settled_at as string | null) ?? null,
  }));

  return error
    ? { shares: current, error: error.message || "Could not tag people." }
    : { shares: current };
}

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

  try {
    const { data: existing, error: fetchError } = await supabase
      .from("transactions")
      .select("id, kind, amount, title, occurred_on")
      .eq("id", parsed.data.transactionId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !existing) {
      const errMsg = extractErrorReason(fetchError, "Transaction not found.");
      await recordActivityLog(supabase, {
        userId: user.id,
        action: "mutation.failed",
        entityType: "transaction",
        entityId: parsed.data.transactionId,
        status: "failed",
        summary: "Failed tag change on transaction",
        details: {
          error: errMsg,
          ...extractErrorDetails(fetchError),
          stage: "fetch_existing",
        },
      });
      return {
        ok: false,
        error: errMsg,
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
      await recordActivityLog(supabase, {
        userId: user.id,
        action: "mutation.failed",
        entityType: "transaction",
        entityId: existing.id,
        status: "failed",
        summary: formatTransactionSummary("Failed tag change on", {
          ...existing,
          amount: Number(existing.amount),
        }),
        details: {
          error: resolved.error,
          occurred_on: existing.occurred_on,
          stage: "category_resolution",
        },
      });
      return { ok: false, error: resolved.error };
    }

    const { data: updated, error: updateError } = await supabase
      .from("transactions")
      .update({ category_id: resolved.categoryId })
      .eq("id", existing.id)
      .eq("user_id", user.id)
      .select(
        TRANSACTION_SELECT,
      )
      .single();

    if (updateError || !updated) {
      const errMsg = extractErrorReason(updateError, "Could not update category.");
      await recordActivityLog(supabase, {
        userId: user.id,
        action: "mutation.failed",
        entityType: "transaction",
        entityId: existing.id,
        status: "failed",
        summary: formatTransactionSummary("Failed tag change on", {
          ...existing,
          amount: Number(existing.amount),
        }),
        details: {
          error: errMsg,
          ...extractErrorDetails(updateError),
          occurred_on: existing.occurred_on,
          stage: "db_update",
        },
      });
      return {
        ok: false,
        error: errMsg,
      };
    }

    await recordActivityLog(supabase, {
      userId: user.id,
      action: "transaction.category_updated",
      entityType: "transaction",
      entityId: updated.id,
      status: "succeeded",
      summary: formatTransactionSummary("Retagged", {
        ...updated,
        amount: Number(updated.amount),
      }),
      details: {
        amount: Number(updated.amount),
        kind: updated.kind,
        occurred_on: updated.occurred_on,
        title: updated.title,
        created_category: resolved.createdCategory?.name ?? null,
      },
    });

    invalidateTransactionCaches(user.id, Boolean(resolved.createdCategory));
    return {
      ok: true,
      transaction: normalizeTransactionRow(updated),
      createdCategory: resolved.createdCategory,
    };
  } catch (err) {
    const errMsg = extractErrorReason(err, "Unexpected server error while updating category.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "transaction",
      entityId: parsed.data.transactionId,
      status: "failed",
      summary: "Failed tag change on transaction",
      details: {
        error: errMsg,
        ...extractErrorDetails(err),
        stage: "server_exception",
      },
    });
    return { ok: false, error: errMsg };
  }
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

  try {
    const { data: snapshot } = await supabase
      .from("transactions")
      .select("id, kind, amount, title, occurred_on")
      .eq("id", transactionId)
      .eq("user_id", user.id)
      .maybeSingle();

    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("id", transactionId)
      .eq("user_id", user.id);

    if (error) {
      const errMsg = extractErrorReason(error, "Could not delete transaction.");
      await recordActivityLog(supabase, {
        userId: user.id,
        action: "mutation.failed",
        entityType: "transaction",
        entityId: transactionId,
        status: "failed",
        summary: snapshot
          ? formatTransactionSummary("Failed to delete", {
              ...snapshot,
              amount: Number(snapshot.amount),
            })
          : "Failed to delete transaction",
        details: {
          error: errMsg,
          ...extractErrorDetails(error),
          occurred_on: snapshot?.occurred_on,
          stage: "db_delete",
        },
      });
      return { ok: false, error: errMsg };
    }

    await recordActivityLog(supabase, {
      userId: user.id,
      action: "transaction.deleted",
      entityType: "transaction",
      entityId: transactionId,
      status: "succeeded",
      summary: snapshot
        ? formatTransactionSummary("Deleted", {
            ...snapshot,
            amount: Number(snapshot.amount),
          })
        : "Deleted transaction",
      details: snapshot
        ? {
            amount: Number(snapshot.amount),
            kind: snapshot.kind,
            occurred_on: snapshot.occurred_on,
            title: snapshot.title,
          }
        : {},
    });

    invalidateTransactionCaches(user.id);
    return { ok: true };
  } catch (err) {
    const errMsg = extractErrorReason(err, "Unexpected server error while deleting transaction.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "transaction",
      entityId: transactionId,
      status: "failed",
      summary: "Failed to delete transaction",
      details: {
        error: errMsg,
        ...extractErrorDetails(err),
        stage: "server_exception",
      },
    });
    return { ok: false, error: errMsg };
  }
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

  try {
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
        TRANSACTION_SELECT,
      )
      .single();

    if (error || !inserted) {
      const errMsg = extractErrorReason(error, "Could not restore transaction.");
      await recordActivityLog(supabase, {
        userId: user.id,
        action: "mutation.failed",
        entityType: "transaction",
        entityId: tx.id,
        status: "failed",
        summary: formatTransactionSummary("Failed to restore", tx),
        details: {
          error: errMsg,
          ...extractErrorDetails(error),
          amount: tx.amount,
          occurred_on: tx.occurred_on,
          stage: "db_restore",
        },
      });
      return {
        ok: false,
        error: errMsg,
      };
    }

    await recordActivityLog(supabase, {
      userId: user.id,
      action: "transaction.restored",
      entityType: "transaction",
      entityId: inserted.id,
      status: "succeeded",
      summary: formatTransactionSummary("Restored", {
        ...tx,
        amount: Number(inserted.amount),
      }),
      details: {
        amount: Number(inserted.amount),
        kind: inserted.kind,
        occurred_on: inserted.occurred_on,
        title: inserted.title,
      },
    });

    invalidateTransactionCaches(user.id);
    return {
      ok: true,
      transaction: normalizeTransactionRow(inserted),
    };
  } catch (err) {
    const errMsg = extractErrorReason(err, "Unexpected server error while restoring transaction.");
    await recordActivityLog(supabase, {
      userId: user.id,
      action: "mutation.failed",
      entityType: "transaction",
      entityId: tx.id,
      status: "failed",
      summary: formatTransactionSummary("Failed to restore", tx),
      details: {
        error: errMsg,
        ...extractErrorDetails(err),
        amount: tx.amount,
        occurred_on: tx.occurred_on,
        stage: "server_exception",
      },
    });
    return { ok: false, error: errMsg };
  }
}
