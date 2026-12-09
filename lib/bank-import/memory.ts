"use client";

import type { BankImportHints } from "@/lib/parsers/bank-alert";
import { normalizeBankHintKey, payeeHintKey } from "@/lib/parsers/bank-alert";

const STORAGE_KEY = "paisa_bank_import_hints_v1";
/** Max remembered payee -> category mappings (oldest evicted first). */
const MAX_PAYEE_HINTS = 200;

const emptyHints = (): BankImportHints => ({
  accountByLast4: {},
  accountByBank: {},
  categoryByPayee: {},
});

export function loadBankImportHints(): BankImportHints {
  if (typeof window === "undefined") return emptyHints();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyHints();
    const parsed = JSON.parse(raw) as Partial<BankImportHints>;
    return {
      accountByLast4: parsed.accountByLast4 ?? {},
      accountByBank: parsed.accountByBank ?? {},
      categoryByPayee: parsed.categoryByPayee ?? {},
    };
  } catch {
    return emptyHints();
  }
}

export interface BankImportMemoryEntry {
  last4?: string | null;
  bankLabel?: string | null;
  accountId: string;
  /** The parsed (not user-edited) title, so lookups match the next parse. */
  parsedTitle: string;
  rawPayee: string;
  categoryId: string | null;
  /** False when the category is the untouched "Other"/fallback suggestion. */
  learnCategory: boolean;
}

/** Call only after the import succeeded on the server. */
export function rememberBankImportSelections(entries: BankImportMemoryEntry[]): void {
  if (typeof window === "undefined" || entries.length === 0) return;
  try {
    const current = loadBankImportHints();
    for (const entry of entries) {
      if (entry.accountId) {
        if (entry.last4) {
          current.accountByLast4[entry.last4] = entry.accountId;
        }
        if (entry.bankLabel) {
          const bankKey = normalizeBankHintKey(entry.bankLabel);
          if (bankKey) current.accountByBank[bankKey] = entry.accountId;
        }
      }
      if (entry.categoryId && entry.learnCategory) {
        const payeeKey = payeeHintKey(entry.parsedTitle, entry.rawPayee);
        if (payeeKey.length >= 3) {
          // Re-insert so the key moves to the "newest" end for eviction.
          delete current.categoryByPayee[payeeKey];
          current.categoryByPayee[payeeKey] = entry.categoryId;
        }
      }
    }

    const payeeKeys = Object.keys(current.categoryByPayee);
    for (const key of payeeKeys.slice(0, Math.max(0, payeeKeys.length - MAX_PAYEE_HINTS))) {
      delete current.categoryByPayee[key];
    }

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors cleanly
  }
}
