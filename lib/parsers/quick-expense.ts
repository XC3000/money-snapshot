import type { AccountRecord, CategoryRecord } from "@/lib/types/finance";
import {
  describeDate,
  formatLocalISODate,
  parseNaturalDate,
  type DateMatch,
} from "./natural-date.ts";
import { extractLeadingWhatsAppHeader } from "./whatsapp.ts";

export { formatLocalISODate } from "./natural-date.ts";

export type QuickTokenType =
  | "amount"
  | "date"
  | "category"
  | "account"
  | "keyword"
  | "separator";

export interface QuickToken {
  type: QuickTokenType;
  start: number;
  end: number;
}

export type CategoryMatchType = "hashtag" | "learned" | "keyword" | "fallback";

export interface ParsedQuickExpense {
  amount: number | null;
  occurredOn: string;
  dateLabel: string;
  dateMatched: boolean;
  date: DateMatch | null;
  category: CategoryRecord | null;
  categoryMatchType: CategoryMatchType;
  /** The word that triggered a keyword / learned match. */
  categoryMatchedBy: string | null;
  /** `#Coffee` that matched no category — the UI offers to create it. */
  unmatchedHashtag: string | null;
  account: AccountRecord | null;
  accountMatchType: "mention" | "default";
  unmatchedMention: string | null;
  title: string;
  description: string;
  /** Token spans in raw-input coordinates (sorted), for inline highlighting. */
  tokens: QuickToken[];
}

export interface QuickParseOptions {
  categories: CategoryRecord[];
  accounts?: AccountRecord[];
  /** Learned keyword → categoryId hints (lowercase keys). */
  hints?: Record<string, string>;
  defaultAccountId?: string | null;
  referenceDate?: Date;
}

export interface ActiveTrigger {
  trigger: "#" | "@";
  query: string;
  start: number;
  end: number;
}

const MAX_AMOUNT = 1_000_000_000;

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Replace [start, end) with spaces so later extractors skip it but indices stay aligned. */
function mask(text: string, start: number, end: number): string {
  return text.slice(0, start) + " ".repeat(end - start) + text.slice(end);
}

function normalizeName(text: string): string {
  return text.trim().toLowerCase();
}

function compact(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function nameWords(name: string): string[] {
  return normalizeName(name)
    .split(/[\s&/,+-]+/)
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Fuzzy name matching (categories and accounts share the same scoring)
// ---------------------------------------------------------------------------

function scoreName(name: string, query: string): number | null {
  const lower = normalizeName(name);
  const q = normalizeName(query);
  if (!q) return null;
  if (lower === q || compact(name) === compact(query)) return 0;
  if (lower.startsWith(q) || compact(name).startsWith(compact(query))) return 1;
  if (nameWords(name).some((w) => w.startsWith(q))) return 2;
  if (lower.includes(q)) return 3;
  return null;
}

function rankByName<T extends { name: string }>(query: string, items: T[]): T[] {
  if (!query.trim()) return items;
  return items
    .map((item) => ({ item, score: scoreName(item.name, query) }))
    .filter((x): x is { item: T; score: number } => x.score !== null)
    .sort((a, b) => a.score - b.score || a.item.name.localeCompare(b.item.name))
    .map((x) => x.item);
}

export function matchExpenseCategory(
  query: string,
  expenseCategories: CategoryRecord[],
  options?: { minPrefixLength?: number },
): CategoryRecord | null {
  const q = normalizeName(query);
  if (!q) return null;
  const exact = expenseCategories.find((c) => normalizeName(c.name) === q);
  if (exact) return exact;
  if (q.length < (options?.minPrefixLength ?? 1)) return null;
  return rankByName(q, expenseCategories)[0] ?? null;
}

export function filterExpenseCategories(
  query: string,
  expenseCategories: CategoryRecord[],
): CategoryRecord[] {
  return rankByName(query, expenseCategories);
}

export function filterAccounts(
  query: string,
  accounts: AccountRecord[],
): AccountRecord[] {
  return rankByName(query, accounts);
}

// ---------------------------------------------------------------------------
// Extractors — all operate on a masked copy and return raw-coordinate spans
// ---------------------------------------------------------------------------

/**
 * Finds `#Name` / `@Name`. Multi-word names (`#Food & Dining`, `@HDFC Bank`)
 * win when typed in full; otherwise the single token after the trigger is
 * fuzzy-matched.
 */
function extractMention<T extends { name: string }>(
  text: string,
  trigger: "#" | "@",
  items: T[],
): { item: T | null; unmatched: string | null; start: number; end: number } | null {
  const re = trigger === "#" ? /(?:^|\s)#([^\s#@]+)/ : /(?:^|\s)@([^\s#@]+)/;
  const match = re.exec(text);
  if (!match) return null;

  const start = match.index + match[0].indexOf(trigger);
  const after = text.slice(start + 1);
  const afterLower = after.toLowerCase();

  const byLength = [...items].sort(
    (a, b) => b.name.trim().length - a.name.trim().length,
  );
  for (const item of byLength) {
    const name = item.name.trim();
    if (!name.includes(" ")) continue;
    if (afterLower.startsWith(name.toLowerCase())) {
      const next = after[name.length];
      if (next === undefined || /\s/.test(next)) {
        return { item, unmatched: null, start, end: start + 1 + name.length };
      }
    }
  }

  const token = match[1];
  const found = rankByName(token, items)[0] ?? null;
  return {
    item: found,
    unmatched: found ? null : token,
    start,
    end: start + 1 + token.length,
  };
}

const AMOUNT_RE =
  /(?<![\p{L}\p{N}#@.,:])((?:₹|rs\.?|inr)\s*)?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(k|l|cr|\s?lakhs?|\s?lacs?)?(?:\/-)?(?![\p{L}\p{N}:])/giu;

function extractAmount(
  text: string,
): { amount: number; start: number; end: number } | null {
  AMOUNT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = AMOUNT_RE.exec(text)) !== null) {
    const suffix = (match[3] ?? "").trim().toLowerCase();
    const multiplier =
      suffix === "k"
        ? 1_000
        : suffix === "cr"
          ? 10_000_000
          : suffix.startsWith("l")
            ? 100_000
            : 1;
    const value = Number.parseFloat(match[2].replace(/,/g, "")) * multiplier;
    if (Number.isFinite(value) && value > 0 && value <= MAX_AMOUNT) {
      return {
        amount: Math.round(value * 100) / 100,
        start: match.index,
        end: match.index + match[0].length,
      };
    }
  }
  return null;
}

/** Words of the masked text with their raw-coordinate spans. */
function wordsWithSpans(text: string): { word: string; start: number; end: number }[] {
  const out: { word: string; start: number; end: number }[] = [];
  const re = /[^\s]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    out.push({ word: m[0], start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** Lowercase letter-only key used for learned hints. */
export function hintKey(word: string): string {
  return word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

const HINT_STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "from",
  "with",
  "via",
  "paid",
  "bought",
  "spent",
  "to",
  "at",
  "on",
  "of",
]);

export function isHintableWord(word: string): boolean {
  const key = hintKey(word);
  return key.length >= 3 && !/^\d+$/.test(key) && !HINT_STOP_WORDS.has(key);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Parses a one-line expense such as
 * `450 25 aug #food @hdfc Swiggy dinner // split with Ana`.
 *
 * - amount: `450`, `₹1,250.50`, `rs 99`, `1.5k`, `2L`, `450/-`
 * - date: see `parseNaturalDate` (never resolves a year-less date into the future)
 * - `#category`, `@account` with fuzzy matching
 * - text before `//` (or `|`) is the title, text after is the description
 */
export function parseQuickExpense(
  rawInput: string,
  options: QuickParseOptions,
): ParsedQuickExpense {
  const referenceDate = options.referenceDate ?? new Date();
  const expenseCategories = options.categories.filter((c) => c.kind === "expense");
  const accounts = (options.accounts ?? []).filter((a) => !a.archived);
  const fallbackCategory =
    expenseCategories.find((c) => normalizeName(c.name) === "other") ??
    expenseCategories[0] ??
    null;

  const tokens: QuickToken[] = [];
  let work = rawInput;

  // 0. Leading WhatsApp message header (`[11/12, 00:41] Richard: `)
  const waHeader = extractLeadingWhatsAppHeader(work, referenceDate);
  if (waHeader) {
    work = mask(work, 0, waHeader.headerEnd);
  }

  // 1. Description separator
  let description = "";
  const sep = /\/\/|(?<=\s|^)\|(?=\s|$)/.exec(work);
  if (sep) {
    const sepEnd = sep.index + sep[0].length;
    description = normalizeWhitespace(work.slice(sepEnd));
    tokens.push({ type: "separator", start: sep.index, end: sepEnd });
    work = mask(work, sep.index, work.length);
  }

  // 2. #category
  let category: CategoryRecord | null = null;
  let categoryMatchType: CategoryMatchType = "fallback";
  let categoryMatchedBy: string | null = null;
  let unmatchedHashtag: string | null = null;
  const hash = extractMention(work, "#", expenseCategories);
  if (hash) {
    tokens.push({ type: "category", start: hash.start, end: hash.end });
    work = mask(work, hash.start, hash.end);
    if (hash.item) {
      category = hash.item;
      categoryMatchType = "hashtag";
    } else {
      unmatchedHashtag = hash.unmatched;
    }
  }

  // 3. @account
  let account: AccountRecord | null = null;
  let accountMatchType: ParsedQuickExpense["accountMatchType"] = "default";
  let unmatchedMention: string | null = null;
  const at = extractMention(work, "@", accounts);
  if (at) {
    tokens.push({ type: "account", start: at.start, end: at.end });
    work = mask(work, at.start, at.end);
    if (at.item) {
      account = at.item;
      accountMatchType = "mention";
    } else {
      unmatchedMention = at.unmatched;
    }
  }
  if (!account) {
    account =
      accounts.find((a) => a.is_default) ??
      accounts.find((a) => a.id === options.defaultAccountId) ??
      accounts[0] ??
      null;
  }

  // 4 + 5. Date, then amount. If a bare 4-digit year swallowed the only
  // number ("25 aug 2000 rent"), retry reading it as the amount instead.
  let date = parseNaturalDate(work, referenceDate);
  let afterDate = date ? mask(work, date.start, date.end) : work;
  let amountMatch = extractAmount(afterDate);
  if (date?.bareYear && !amountMatch) {
    const retry = parseNaturalDate(work, referenceDate, { allowBareYear: false });
    if (retry) {
      const retryRest = mask(work, retry.start, retry.end);
      const retryAmount = extractAmount(retryRest);
      if (retryAmount) {
        date = retry;
        afterDate = retryRest;
        amountMatch = retryAmount;
      }
    }
  }
  if (date) tokens.push({ type: "date", start: date.start, end: date.end });
  work = afterDate;
  if (amountMatch) {
    tokens.push({ type: "amount", start: amountMatch.start, end: amountMatch.end });
    work = mask(work, amountMatch.start, amountMatch.end);
  }
  if (!date && waHeader) {
    date = {
      iso: waHeader.occurredOn,
      start: waHeader.dateTokenStart,
      end: waHeader.dateTokenEnd,
      inferredYear: false,
      rolledBack: false,
      isFuture: waHeader.isFuture,
      bareYear: false,
    };
    tokens.push({ type: "date", start: date.start, end: date.end });
  }

  // 6. Title = whatever is left.
  const title = normalizeWhitespace(work);
  const words = wordsWithSpans(work);

  // 7. Category inference when no #tag matched: learned hint → keyword.
  if (!category && !unmatchedHashtag) {
    const hints = options.hints ?? {};
    for (const w of words) {
      const key = hintKey(w.word);
      const hinted = key ? hints[key] : undefined;
      const hintedCategory = hinted
        ? expenseCategories.find((c) => c.id === hinted)
        : undefined;
      if (hintedCategory) {
        category = hintedCategory;
        categoryMatchType = "learned";
        categoryMatchedBy = w.word;
        tokens.push({ type: "keyword", start: w.start, end: w.end });
        break;
      }
    }
  }

  if (!category && !unmatchedHashtag && words.length > 0) {
    // First word by prefix ("groc" → Groceries), else any word equal to the
    // first word of a category name ("uber to office transport").
    const first = words[0];
    const firstKey = hintKey(first.word);
    // Prefix / word-start only — substring matches are too loose for un-tagged text.
    const firstCat =
      firstKey.length >= 3
        ? (expenseCategories
            .map((c) => ({ c, s: scoreName(c.name, firstKey) }))
            .filter((x) => x.s !== null && x.s <= 2)
            .sort((a, b) => a.s! - b.s!)[0]?.c ?? null)
        : null;
    let keyword: { w: typeof first; cat: CategoryRecord } | null = firstCat
      ? { w: first, cat: firstCat }
      : null;
    if (!keyword) {
      for (const w of words.slice(1)) {
        const key = hintKey(w.word);
        if (key.length < 4) continue;
        const cat = expenseCategories.find((c) => nameWords(c.name)[0] === key);
        if (cat) {
          keyword = { w, cat };
          break;
        }
      }
    }
    if (keyword) {
      category = keyword.cat;
      categoryMatchType = "keyword";
      categoryMatchedBy = keyword.w.word;
      tokens.push({ type: "keyword", start: keyword.w.start, end: keyword.w.end });
    }
  }

  if (!category) {
    category = fallbackCategory;
    categoryMatchType = "fallback";
  }

  const occurredOn = date?.iso ?? formatLocalISODate(referenceDate);

  return {
    amount: amountMatch?.amount ?? null,
    occurredOn,
    dateLabel: describeDate(occurredOn, referenceDate),
    dateMatched: Boolean(date),
    date,
    category,
    categoryMatchType,
    categoryMatchedBy,
    unmatchedHashtag,
    account,
    accountMatchType,
    unmatchedMention,
    title,
    description,
    tokens: tokens.sort((a, b) => a.start - b.start),
  };
}

/** The `#query` / `@query` currently being typed at the caret, if any. */
export function getActiveTrigger(
  text: string,
  cursorPos: number,
): ActiveTrigger | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const before = text.slice(0, safeCursor);
  const match = before.match(/(?:^|\s)([#@])([^\s#@]*)$/);
  if (!match || match.index === undefined) return null;
  const start = match.index + match[0].indexOf(match[1]);
  return {
    trigger: match[1] as "#" | "@",
    query: match[2],
    start,
    end: safeCursor,
  };
}

/** Back-compat helper for `#` only. */
export function getActiveHashtagQuery(text: string, cursorPos: number) {
  const active = getActiveTrigger(text, cursorPos);
  if (!active || active.trigger !== "#") return null;
  return { query: active.query, start: active.start, end: active.end };
}

/** "coffee beans" → "Coffee beans" — used when creating a category from `#coffee`. */
export function toCategoryName(raw: string): string {
  const clean = raw.replace(/[-_]+/g, " ").trim().slice(0, 30);
  return clean ? clean[0].toUpperCase() + clean.slice(1) : clean;
}
