import { hintKey, isHintableWord } from "@/lib/parsers/quick-expense";

/**
 * Small, device-local memory for Quick expense:
 * - the last account used (pre-selected next time)
 * - learned keyword → category hints ("swiggy" → Food & Dining)
 *
 * Stored in localStorage; every access is guarded so SSR and private-mode
 * storage failures degrade to "no memory" rather than throwing.
 */

const STORAGE_KEY = "paisa.quickAdd.v1";
const MAX_HINTS = 200;

interface QuickAddMemory {
  lastAccountId: string | null;
  /** keyword → { categoryId, updatedAt } */
  hints: Record<string, { c: string; t: number }>;
}

const EMPTY: QuickAddMemory = { lastAccountId: null, hints: {} };

function read(): QuickAddMemory {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<QuickAddMemory>;
    return {
      lastAccountId:
        typeof parsed.lastAccountId === "string" ? parsed.lastAccountId : null,
      hints:
        parsed.hints && typeof parsed.hints === "object" ? parsed.hints : {},
    };
  } catch {
    return EMPTY;
  }
}

function write(memory: QuickAddMemory) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // Storage full / disabled — memory is a nicety, ignore.
  }
}

export function loadQuickAddMemory(): {
  lastAccountId: string | null;
  hints: Record<string, string>;
} {
  const memory = read();
  const hints: Record<string, string> = {};
  for (const [key, value] of Object.entries(memory.hints)) {
    if (value && typeof value.c === "string") hints[key] = value.c;
  }
  return { lastAccountId: memory.lastAccountId, hints };
}

/**
 * Remember the account, and (when `learnCategory`) map the title's first
 * meaningful word to the chosen category.
 */
export function recordQuickAddSave({
  title,
  categoryId,
  accountId,
  learnCategory,
}: {
  title: string;
  categoryId: string | null;
  accountId: string;
  learnCategory: boolean;
}) {
  const memory = read();
  const next: QuickAddMemory = {
    lastAccountId: accountId,
    hints: { ...memory.hints },
  };

  if (learnCategory && categoryId) {
    const word = title.split(/\s+/).find(isHintableWord);
    const key = word ? hintKey(word) : "";
    if (key) {
      next.hints[key] = { c: categoryId, t: Date.now() };
      const entries = Object.entries(next.hints);
      if (entries.length > MAX_HINTS) {
        entries
          .sort((a, b) => a[1].t - b[1].t)
          .slice(0, entries.length - MAX_HINTS)
          .forEach(([k]) => delete next.hints[k]);
      }
    }
  }

  write(next);
}
