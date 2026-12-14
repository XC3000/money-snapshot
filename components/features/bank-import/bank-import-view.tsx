"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarX2,
  Check,
  CopyCheck,
  ClipboardPaste,
  CreditCard,
  Mail,
  MessageCircle,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { CategoryCombobox } from "@/components/features/transactions/category-combobox";
import { useQuickAdd } from "@/components/features/transactions/quick-add-provider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { NativeSelect, Segmented } from "@/components/ui/fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { logFailedMutationAction } from "@/lib/actions/activity";
import {
  checkImportedFingerprintsAction,
  importBankAlertsAction,
  type BankImportEntryInput,
} from "@/lib/actions/bank-import";
import {
  loadBankImportHints,
  rememberBankImportSelections,
  type BankImportMemoryEntry,
} from "@/lib/bank-import/memory";
import { formatINR } from "@/lib/format/currency";
import { extractErrorDetails, extractErrorReason } from "@/lib/format/error";
import { formatLocalISODate } from "@/lib/parsers/natural-date";
import { parseBankAlerts } from "@/lib/parsers/bank-alert";
import { loadQuickAddMemory, recordQuickAddSave } from "@/lib/quick-add/memory";
import type { TransactionRecord } from "@/lib/types/finance";
import { cn } from "@/lib/utils";
import { saveTransactionSchema } from "@/lib/validation/transactions";

interface RowOverride {
  selected?: boolean;
  kind?: "expense" | "income";
  amount?: string;
  occurredOn?: string;
  title?: string;
  description?: string;
  accountId?: string;
  categoryId?: string;
  customCategoryName?: string;
}

/** Must match `public/sw.js` (POST share target -> Cache Storage hand-off). */
const SHARE_CACHE = "paisa-share-target";
const SHARE_KEY = "/__share/latest";
export const PENDING_IMPORT_STORAGE_KEY = "paisa_pending_import_text";

const SAMPLE_BANK_THREAD = `The transaction on your IndusInd Bank Credit Card ending 7420 for INR 150.00 on 09-12-2026 11:19:26 pm at Upi Faraaz Rahman is Approved. Available Limit: INR 154,197.58.

Rs.950.00 spent on your SBI Credit Card ending 7093 at ZARA0841955 on 06/12/26. Trxn. not done by you?

[11/12, 00:41] Richard: INR 1,208.78 spent using ICICI Bank Card XX1004 on 11-Dec-26 on AMAZON PAY IN G. Avl Limit: INR 2,53,455.49.
[11/12, 00:41] Richard: 330 Myntra`;

/**
 * Standalone SMS, Email & PWA Share Target capture view.
 * Completely independent from Quick Add (`quick-expense`).
 */
export function BankImportView({ initialText = "" }: { initialText?: string }) {
  const {
    accounts,
    categories,
    addCategoryLocal,
    emitTransactionEvent,
    pushOptimisticActivity,
    resolveOptimisticActivity,
  } = useQuickAdd();

  const router = useRouter();
  const [rawText, setRawText] = useState(initialText);
  // Keyed by alert fingerprint, so edits survive re-parses of the textarea.
  const [overrides, setOverrides] = useState<Record<string, RowOverride>>({});
  const [hints, setHints] = useState(() => loadBankImportHints());
  const [quickMemory, setQuickMemory] = useState(() => loadQuickAddMemory());
  const [importedCount, setImportedCount] = useState(0);
  /** Fingerprints the server says are already saved as transactions. */
  const [alreadyImported, setAlreadyImported] = useState<Set<string>>(
    () => new Set(),
  );
  const todayIso = formatLocalISODate(new Date());

  // Shared text must not linger in the URL (history, logs, login redirects).
  // POST shares arrive via the service worker as `?shared=1` + Cache Storage;
  // GET shares (no SW yet) arrive as query params and are stripped here.
  const handledShareRef = useRef(false);
  useEffect(() => {
    if (handledShareRef.current) return;
    handledShareRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.has("shared") && "caches" in window) {
      void (async () => {
        try {
          const cache = await caches.open(SHARE_CACHE);
          const res = await cache.match(SHARE_KEY);
          if (res) {
            const shared = await res.text();
            await cache.delete(SHARE_KEY);
            if (shared.trim()) setRawText(shared);
          }
        } catch {
          // Cache Storage unavailable; the user can paste instead.
        }
      })();
    } else if (!initialText) {
      try {
        const pending = window.sessionStorage.getItem(PENDING_IMPORT_STORAGE_KEY);
        if (pending) {
          window.sessionStorage.removeItem(PENDING_IMPORT_STORAGE_KEY);
          if (pending.trim()) setRawText(pending);
        }
      } catch {
        // Ignore storage errors cleanly.
      }
    }
    if (params.size > 0) {
      router.replace("/import", { scroll: false });
    }
  }, [router, initialText]);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived),
    [accounts],
  );

  const parsedAlerts = useMemo(
    () =>
      parseBankAlerts(rawText, {
        accounts: activeAccounts,
        categories,
        hints,
        quickHints: quickMemory.hints,
        defaultAccountId: quickMemory.lastAccountId,
      }),
    [rawText, activeAccounts, categories, hints, quickMemory],
  );

  const rows = useMemo(
    () =>
      parsedAlerts.map((alert) => {
        const ov = overrides[alert.id] ?? {};
        const kind = ov.kind ?? alert.kind;
        const amountStr = ov.amount ?? String(alert.amount);
        const amountNum = Number.parseFloat(amountStr);
        const occurredOn = ov.occurredOn ?? alert.occurredOn;
        const title = ov.title ?? alert.title;
        const description = ov.description ?? alert.description;
        const accountId = ov.accountId ?? alert.matchedAccountId;
        const categoryId =
          ov.categoryId !== undefined
            ? ov.categoryId
            : kind === alert.kind
              ? alert.suggestedCategoryId
              : "";
        const customCategoryName =
          ov.customCategoryName ??
          (kind === alert.kind ? (alert.suggestedCustomCategoryName ?? "") : "");
        const isDuplicate = alreadyImported.has(alert.fingerprint);
        const isFuture = occurredOn > todayIso;
        const selected = ov.selected ?? (!isDuplicate && !isFuture);

        return {
          alert,
          selected,
          kind,
          amountStr,
          amountNum: Number.isFinite(amountNum) ? amountNum : 0,
          occurredOn,
          title,
          description,
          accountId,
          categoryId,
          customCategoryName,
          isDuplicate,
          isFuture,
        };
      }),
    [parsedAlerts, overrides, alreadyImported, todayIso],
  );

  // Ask the server which detected alerts were imported before (debounced).
  const fingerprintKey = parsedAlerts.map((a) => a.fingerprint).join(",");
  useEffect(() => {
    if (!fingerprintKey) return;
    const fingerprints = fingerprintKey.split(",");
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void checkImportedFingerprintsAction(fingerprints).then((existing) => {
        if (cancelled) return;
        setAlreadyImported((prev) => {
          const next = new Set(prev);
          for (const fp of existing) next.add(fp);
          return next;
        });
      });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [fingerprintKey]);

  const selectedRows = rows.filter((r) => r.selected);

  function updateRow(id: string, patch: Partial<RowOverride>) {
    setOverrides((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? {}), ...patch },
    }));
  }

  async function handlePasteClipboard() {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        toast.info("Clipboard is empty.");
        return;
      }
      setRawText(clip);
      toast.success("Pasted alert text");
    } catch {
      toast.error("Clipboard permission denied — paste directly into the box.");
    }
  }

  function handleImport() {
    if (selectedRows.length === 0) {
      toast.error("Select at least one detected alert to import.");
      return;
    }
    if (activeAccounts.length === 0) {
      toast.error("Create an account first before importing.");
      return;
    }
    const futureRow = selectedRows.find((r) => r.isFuture);
    if (futureRow) {
      toast.error(
        `${futureRow.title || "An alert"} is dated in the future. Fix the date or unselect it.`,
      );
      return;
    }

    const requestEntries: BankImportEntryInput[] = [];
    const memoryToSave: BankImportMemoryEntry[] = [];

    for (const row of selectedRows) {
      const candidate = {
        kind: row.kind,
        amount: row.amountNum,
        occurredOn: row.occurredOn,
        accountId: row.accountId,
        transferAccountId: null,
        categoryId: row.customCategoryName.trim() ? null : row.categoryId || null,
        customCategoryName: row.customCategoryName.trim() || undefined,
        title: row.title.trim(),
        description: row.description.trim(),
      };
      const check = saveTransactionSchema.safeParse(candidate);
      if (!check.success) {
        toast.error(
          `${row.title || "Alert"}: ${check.error.issues[0]?.message ?? "Check fields"}`,
        );
        return;
      }
      requestEntries.push({
        entry: check.data,
        // A row the user re-selects despite "Already imported" is a deliberate
        // second payment: send no fingerprint so the server won't skip it.
        importFingerprint: row.isDuplicate ? null : row.alert.fingerprint,
      });
      const categoryUntouched =
        row.categoryId === row.alert.suggestedCategoryId && !row.customCategoryName;
      memoryToSave.push({
        last4: row.alert.sourceKind === "bank_alert" ? row.alert.last4 : null,
        bankLabel: row.alert.sourceKind === "bank_alert" ? row.alert.bankLabel : null,
        accountId: check.data.accountId,
        parsedTitle: row.alert.title,
        rawPayee: row.alert.rawPayee,
        categoryId: check.data.categoryId ?? null,
        learnCategory: !(
          categoryUntouched && row.alert.categoryConfidence === "fallback"
        ),
      });
    }

    const nowIso = new Date().toISOString();
    const baseStamp = Date.now();
    const stagedOptimistic: {
      tempId: string;
      activityKey: string;
      tx: TransactionRecord;
    }[] = requestEntries.map(({ entry }, idx) => {
      const tempId = `temp-import-${baseStamp}-${idx}`;
      const activityKey = `act-import-${baseStamp}-${idx}`;
      const tx: TransactionRecord = {
        id: tempId,
        account_id: entry.accountId,
        category_id: entry.categoryId ?? null,
        kind: entry.kind,
        amount: Math.round(entry.amount * 100) / 100,
        occurred_on: entry.occurredOn,
        title: entry.title?.trim() || entry.customCategoryName?.trim() || null,
        description: entry.description?.trim() || null,
        transfer_account_id: null,
        created_at: nowIso,
      };
      emitTransactionEvent({
        type: "upsert_optimistic",
        tempId,
        transaction: tx,
      });
      pushOptimisticActivity({
        tempKey: activityKey,
        action: "transaction.created",
        entityType: "transaction",
        summary: `Imported ${entry.kind} ${formatINR(tx.amount)}${tx.title ? ` · ${tx.title}` : ""}`,
        details: {
          amount: tx.amount,
          kind: tx.kind,
          occurred_on: tx.occurred_on,
          source: "bank_import",
        },
      });
      return { tempId, activityKey, tx };
    });

    const batchCount = requestEntries.length;
    // Keep what the user pasted/edited so a failure can put it back.
    const snapshot = { rawText, overrides };
    setRawText("");
    setOverrides({});

    const rollbackAll = (message: string) => {
      for (const item of stagedOptimistic) {
        emitTransactionEvent({
          type: "rollback",
          tempId: item.tempId,
          transaction: item.tx,
        });
        resolveOptimisticActivity(item.activityKey, {
          status: "failed",
          errorMessage: message,
        });
      }
      // Restore the pasted text unless the user already started a new paste.
      setRawText((current) => (current.trim() ? current : snapshot.rawText));
      setOverrides((current) =>
        Object.keys(current).length > 0 ? current : snapshot.overrides,
      );
    };

    void (async () => {
      try {
        const res = await importBankAlertsAction(requestEntries);
        if (!res.ok || !res.outcomes) {
          rollbackAll(res.error ?? "Import failed.");
          toast.error(`${res.error ?? "Could not import."} Your text is restored.`);
          return;
        }

        for (const cat of res.createdCategories ?? []) {
          addCategoryLocal(cat);
        }

        let inserted = 0;
        let skipped = 0;
        res.outcomes.forEach((outcome, idx) => {
          const item = stagedOptimistic[idx];
          if (!item) return;
          if (outcome.status === "inserted") {
            inserted += 1;
            emitTransactionEvent({
              type: "commit",
              tempId: item.tempId,
              transaction: outcome.transaction,
            });
            resolveOptimisticActivity(item.activityKey, {
              status: "succeeded",
              entityId: outcome.transaction.id,
            });
          } else {
            skipped += 1;
            emitTransactionEvent({
              type: "rollback",
              tempId: item.tempId,
              transaction: item.tx,
            });
            resolveOptimisticActivity(item.activityKey, {
              status: "failed",
              errorMessage: "Already imported earlier — skipped.",
            });
          }
        });

        // Learn account/category hints only from saves that really happened.
        rememberBankImportSelections(
          memoryToSave.filter((_, idx) => res.outcomes?.[idx]?.status === "inserted"),
        );
        selectedRows.forEach((row, idx) => {
          if (
            row.alert.sourceKind === "whatsapp_note" &&
            row.kind === "expense" &&
            res.outcomes?.[idx]?.status === "inserted"
          ) {
            recordQuickAddSave({
              title: row.title.trim(),
              categoryId: row.categoryId || null,
              accountId: row.accountId,
              learnCategory: Boolean(row.categoryId),
            });
          }
        });
        setHints(loadBankImportHints());
        setQuickMemory(loadQuickAddMemory());
        setAlreadyImported((prev) => {
          const next = new Set(prev);
          for (const { importFingerprint } of requestEntries) {
            if (importFingerprint) next.add(importFingerprint);
          }
          return next;
        });
        setImportedCount((n) => n + inserted);

        if (inserted > 0) {
          toast.success(
            `Imported ${inserted} ${inserted === 1 ? "transaction" : "transactions"}${
              skipped > 0 ? ` · skipped ${skipped} already imported` : ""
            }`,
          );
        } else {
          toast.info(
            `Nothing new — ${skipped === 1 ? "that alert was" : `all ${skipped} alerts were`} already imported.`,
          );
        }
      } catch (err) {
        const msg = extractErrorReason(
          err,
          "Unexpected network or server failure while importing alerts.",
        );
        const errorDetails = {
          ...extractErrorDetails(err),
          stage: "client_catch",
        };
        rollbackAll(msg);
        void logFailedMutationAction({
          entityType: "transaction",
          summary: `Failed to import ${batchCount} bank alerts`,
          errorMessage: msg,
          details: { source: "bank_import", count: batchCount, ...errorDetails },
        });
        toast.error(`${msg} Your text is restored.`);
      }
    })();
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="PWA Share Sheet & Chat Capture"
        title="SMS, WhatsApp & Email Import"
        action={
          <Link
            href="/transactions"
            prefetch={true}
            className="press inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-medium text-foreground hover:bg-muted sm:text-sm"
          >
            Transactions
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />

      {/* Capture / Paste Surface */}
      <section className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Share2 className="size-3.5 text-primary" aria-hidden="true" />
            <span>
              Share straight to Paisa from your phone, or paste bank SMS, email
              alerts, and WhatsApp messages below.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePasteClipboard}
              className="h-8 gap-1.5 text-xs"
            >
              <ClipboardPaste className="size-3.5" aria-hidden="true" />
              Paste clipboard
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setRawText(SAMPLE_BANK_THREAD);
                setOverrides({});
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Mail className="size-3.5" aria-hidden="true" />
              Sample thread
            </Button>
            {rawText ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setRawText("");
                  setOverrides({});
                }}
                className="h-8 gap-1 text-xs text-muted-foreground"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Clear
              </Button>
            ) : null}
          </div>
        </div>

        <Textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={5}
          placeholder="Paste bank SMS, email alerts, or WhatsApp messages (e.g. [11/12, 00:41] Richard: 330 Myntra)…"
          aria-label="Bank SMS, WhatsApp, or email text"
          className="font-mono text-xs leading-relaxed sm:text-[13px]"
        />

        {importedCount > 0 && parsedAlerts.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-income/12 px-3.5 py-2.5 text-xs font-medium text-income">
            <span className="inline-flex items-center gap-1.5">
              <Check className="size-4" aria-hidden="true" />
              Imported {importedCount}{" "}
              {importedCount === 1 ? "transaction" : "transactions"} this session.
              Paste another alert or view them in Transactions.
            </span>
            <Link href="/transactions" className="underline">
              View ledger
            </Link>
          </div>
        ) : null}
      </section>

      {/* Extracted Alert Cards */}
      {rows.length > 0 ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
              <h2 className="font-heading text-base font-semibold">
                Detected {rows.length}{" "}
                {rows.length === 1 ? "transaction" : "transactions"}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const allSelected = selectedRows.length === rows.length;
                  const next: Record<string, RowOverride> = {};
                  for (const r of rows) {
                    next[r.alert.id] = {
                      ...(overrides[r.alert.id] ?? {}),
                      selected: !allSelected,
                    };
                  }
                  setOverrides(next);
                }}
                className="text-xs font-medium text-primary hover:underline"
              >
                {selectedRows.length === rows.length
                  ? "Unselect all"
                  : "Select all"}
              </button>
              <Button
                type="button"
                variant="gold"
                size="sm"
                disabled={selectedRows.length === 0 || activeAccounts.length === 0}
                onClick={handleImport}
                className="press h-9 gap-1.5 rounded-full px-4"
              >
                <Check className="size-4" aria-hidden="true" />
                Import {selectedRows.length}{" "}
                {selectedRows.length === 1 ? "entry" : "entries"}
              </Button>
            </div>
          </div>

          <ul className="flex flex-col gap-3">
            {rows.map((row) => {
              const kindCats = categories.filter((c) => c.kind === row.kind);
              const isWhatsAppNote = row.alert.sourceKind === "whatsapp_note";
              const selectedAccount = activeAccounts.find((a) => a.id === row.accountId);
              const isDefaultAccountMatch =
                row.alert.accountMatchConfidence === "fallback" &&
                Boolean(selectedAccount?.is_default) &&
                row.alert.matchedAccountId === selectedAccount?.id;
              const badgeLabel = isWhatsAppNote
                ? row.alert.senderLabel
                  ? `WhatsApp · ${row.alert.senderLabel}`
                  : "Quick note"
                : row.alert.bankLabel
                  ? row.alert.last4
                    ? `${row.alert.bankLabel} ••••${row.alert.last4}`
                    : row.alert.bankLabel
                  : row.alert.last4
                    ? `Card/A/c ••••${row.alert.last4}`
                    : "Detected alert";

              return (
                <li
                  key={row.alert.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-2xl border bg-card p-4 transition-opacity",
                    row.selected
                      ? "border-border"
                      : "border-dashed border-border/70 opacity-60",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium">
                      <Checkbox
                        checked={row.selected}
                        onCheckedChange={(checked) =>
                          updateRow(row.alert.id, {
                            selected: Boolean(checked),
                          })
                        }
                      />
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                        {isWhatsAppNote ? (
                          <MessageCircle
                            className="size-3.5 text-primary"
                            aria-hidden="true"
                          />
                        ) : (
                          <CreditCard
                            className="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                        {badgeLabel}
                      </span>
                      {row.alert.accountMatchConfidence === "remembered" ||
                      row.alert.accountMatchConfidence === "exact" ? (
                        <span className="rounded-full bg-income/12 px-2 py-0.5 text-[11px] font-medium text-income">
                          Account matched
                        </span>
                      ) : row.alert.accountMatchConfidence === "bank" ? (
                        <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[11px] font-medium text-primary">
                          Matched by bank
                        </span>
                      ) : isDefaultAccountMatch ? (
                        <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[11px] font-medium text-primary">
                          Default account
                        </span>
                      ) : null}
                      {row.isDuplicate ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          <CopyCheck className="size-3" aria-hidden="true" />
                          Already imported
                        </span>
                      ) : null}
                      {row.isFuture ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/12 px-2 py-0.5 text-[11px] font-medium text-destructive">
                          <CalendarX2 className="size-3" aria-hidden="true" />
                          Future date
                        </span>
                      ) : null}
                    </label>

                    <div className="flex items-center gap-2">
                      <Segmented<"expense" | "income">
                        label="Transaction type"
                        value={row.kind}
                        onChange={(nextKind) =>
                          updateRow(row.alert.id, {
                            kind: nextKind,
                            categoryId: "",
                            customCategoryName: "",
                          })
                        }
                        options={[
                          {
                            value: "expense",
                            label: (
                              <>
                                <ArrowUpRight
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                Exp
                              </>
                            ),
                            activeClass:
                              "bg-expense text-primary-foreground dark:text-background",
                          },
                          {
                            value: "income",
                            label: (
                              <>
                                <ArrowDownLeft
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                Inc
                              </>
                            ),
                            activeClass:
                              "bg-income text-primary-foreground dark:text-background",
                          },
                        ]}
                      />
                      <button
                        type="button"
                        aria-label="Skip this alert"
                        onClick={() =>
                          updateRow(row.alert.id, { selected: !row.selected })
                        }
                        className="press flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`imp-title-${row.alert.id}`} className="text-xs">
                        Payee / Title
                      </Label>
                      <Input
                        id={`imp-title-${row.alert.id}`}
                        value={row.title}
                        maxLength={120}
                        onChange={(e) =>
                          updateRow(row.alert.id, { title: e.target.value })
                        }
                        className="h-9.5"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`imp-amt-${row.alert.id}`} className="text-xs">
                        Amount (₹)
                      </Label>
                      <Input
                        id={`imp-amt-${row.alert.id}`}
                        inputMode="decimal"
                        value={row.amountStr}
                        onChange={(e) =>
                          updateRow(row.alert.id, {
                            amount: e.target.value.replace(/[^\d.]/g, ""),
                          })
                        }
                        className={cn(
                          "h-9.5 font-heading font-semibold tabular-nums",
                          row.kind === "income"
                            ? "text-income"
                            : "text-expense",
                        )}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`imp-date-${row.alert.id}`} className="text-xs">
                        Date
                      </Label>
                      <DatePicker
                        id={`imp-date-${row.alert.id}`}
                        value={row.occurredOn}
                        max={todayIso}
                        onChange={(iso) =>
                          updateRow(row.alert.id, { occurredOn: iso })
                        }
                        ariaLabel="Transaction date"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`imp-acc-${row.alert.id}`} className="text-xs">
                        Account
                      </Label>
                      <NativeSelect
                        id={`imp-acc-${row.alert.id}`}
                        value={row.accountId}
                        onChange={(e) =>
                          updateRow(row.alert.id, { accountId: e.target.value })
                        }
                      >
                        {activeAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`imp-cat-${row.alert.id}`} className="text-xs">
                        Category
                      </Label>
                      <CategoryCombobox
                        id={`imp-cat-${row.alert.id}`}
                        kind={row.kind}
                        categories={kindCats}
                        selectedCategoryId={row.categoryId}
                        customCategoryName={row.customCategoryName}
                        onChange={({ categoryId, customCategoryName }) =>
                          updateRow(row.alert.id, {
                            categoryId,
                            customCategoryName,
                          })
                        }
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`imp-desc-${row.alert.id}`} className="text-xs">
                        Description / Note
                      </Label>
                      <Input
                        id={`imp-desc-${row.alert.id}`}
                        value={row.description}
                        maxLength={500}
                        onChange={(e) =>
                          updateRow(row.alert.id, {
                            description: e.target.value,
                          })
                        }
                        className="h-10 text-xs text-muted-foreground"
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : rawText.trim().length > 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 p-6 text-center text-sm text-muted-foreground">
          No transaction matched that text yet — paste a bank/UPI alert or a
          short note with an amount and payee (e.g.{" "}
          <code className="font-mono text-xs text-foreground">330 Myntra</code>
          ).
        </div>
      ) : null}
    </div>
  );
}
