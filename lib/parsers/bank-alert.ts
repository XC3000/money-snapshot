import type {
  AccountRecord,
  AccountType,
  CategoryRecord,
  TransactionKind,
} from "@/lib/types/finance";
import { isoToLocalDate } from "./natural-date.ts";
import { parseQuickExpense, toCategoryName } from "./quick-expense.ts";
import { parseWhatsAppMessages } from "./whatsapp.ts";

export interface BankImportHints {
  /** Maps card/account last-4 digits (e.g. `"7420"`) -> `account_id`. */
  accountByLast4: Record<string, string>;
  /** Maps normalized bank keyword (e.g. `"indusind"`) -> `account_id`. */
  accountByBank: Record<string, string>;
  /** Maps normalized payee key (e.g. `"faraazrahman"`) -> `category_id`. */
  categoryByPayee: Record<string, string>;
}

export interface ParsedBankAlert {
  /** Stable across re-parses: equals `fingerprint`. Use as React key / override key. */
  id: string;
  /** Whether this came from a bank/UPI alert or a manual WhatsApp/short note. */
  sourceKind: "bank_alert" | "whatsapp_note";
  /** WhatsApp sender name when parsed from a WhatsApp message header. */
  senderLabel: string | null;
  /** Suggested custom category name from an unmatched `#hashtag` in a note. */
  suggestedCustomCategoryName: string | null;
  /**
   * Content hash of bank + last4 + kind + amount + date + time + payee. Stable for
   * the same alert, so it detects re-pasted alerts (in-paste and against the DB).
   */
  fingerprint: string;
  /** Local time from the alert (`HH:MM:SS`, 24h) when present, else null. */
  occurredAt: string | null;
  /** `"future"` when the alert date is after the reference date (blocks import). */
  dateIssue: "future" | null;
  sourceSnippet: string;
  bankLabel: string | null;
  last4: string | null;
  preferredAccountType: AccountType;
  kind: Exclude<TransactionKind, "transfer">;
  amount: number;
  occurredOn: string;
  rawPayee: string;
  title: string;
  description: string;
  matchedAccountId: string;
  accountMatchConfidence: "remembered" | "exact" | "bank" | "fallback" | "none";
  suggestedCategoryId: string;
  categoryConfidence: "remembered" | "keyword" | "fallback";
}

export interface BankAlertParseOptions {
  accounts: AccountRecord[];
  categories: CategoryRecord[];
  hints?: Partial<BankImportHints>;
  /** Learned Quick Add keyword -> category_id hints (used for WhatsApp notes). */
  quickHints?: Record<string, string>;
  /** Fallback account when no `account.is_default` is configured. */
  defaultAccountId?: string | null;
  referenceDate?: Date;
}

const KNOWN_BANKS: { keyword: string; label: string }[] = [
  { keyword: "state bank of india", label: "SBI" },
  { keyword: "punjab national bank", label: "PNB" },
  { keyword: "bank of baroda", label: "Bank of Baroda" },
  { keyword: "indusind", label: "IndusInd Bank" },
  { keyword: "sbi", label: "SBI" },
  { keyword: "hdfc", label: "HDFC Bank" },
  { keyword: "icici", label: "ICICI Bank" },
  { keyword: "axis", label: "Axis Bank" },
  { keyword: "kotak", label: "Kotak Bank" },
  { keyword: "federal", label: "Federal Bank" },
  { keyword: "idfc", label: "IDFC FIRST Bank" },
  { keyword: "yes bank", label: "Yes Bank" },
  { keyword: "au bank", label: "AU Bank" },
  { keyword: "canara", label: "Canara Bank" },
  { keyword: "pnb", label: "PNB" },
  { keyword: "amex", label: "Amex" },
  { keyword: "rbl", label: "RBL Bank" },
  { keyword: "hsbc", label: "HSBC" },
  { keyword: "citibank", label: "Citibank" },
  { keyword: "standard chartered", label: "Standard Chartered" },
];

const KEYWORD_CATEGORY_RULES: { keywords: string[]; categoryNames: string[] }[] = [
  {
    keywords: [
      "educat*",
      "school",
      "college",
      "loreto",
      "university",
      "tuition",
      "udemy",
      "coursera",
    ],
    categoryNames: ["education"],
  },
  {
    keywords: ["zara", "fashnear", "myntra", "ajio", "uniqlo", "h&m", "apparel", "fashion"],
    categoryNames: ["apparel", "shopping"],
  },
  {
    keywords: ["amazon", "flipkart", "nykaa", "meesho", "decathlon", "croma", "reliance digital"],
    categoryNames: ["shopping"],
  },
  {
    keywords: [
      "store",
      "mart",
      "supermarket",
      "grocery",
      "kirana",
      "bigbasket",
      "blinkit",
      "zepto",
      "instamart",
      "dmart",
      "fresh",
    ],
    categoryNames: ["groceries", "shopping"],
  },
  {
    keywords: [
      "swiggy",
      "zomato",
      "tea",
      "coffee",
      "cafe",
      "starbucks",
      "restaurant",
      "kitchen",
      "bakery",
      "food",
      "eat",
      "biryani",
      "pizza",
      "burger",
      "chai",
    ],
    categoryNames: ["food & dining", "food"],
  },
  {
    keywords: ["petrol", "fuel", "diesel", "hpcl", "bpcl", "iocl", "indianoil", "shell"],
    categoryNames: ["petrol", "transport"],
  },
  {
    keywords: ["parking", "fastag", "toll"],
    categoryNames: ["parking", "transport"],
  },
  {
    keywords: ["uber", "ola", "rapido", "namma yatri", "metro", "irctc", "railway*", "cab", "auto", "autorickshaw"],
    categoryNames: ["transport"],
  },
  {
    keywords: ["flight", "indigo", "airindia", "vistara", "makemytrip", "goibibo", "airbnb", "hotel"],
    categoryNames: ["travel"],
  },
  {
    keywords: [
      "pharmacy",
      "apollo",
      "medplus",
      "pharmeasy",
      "1mg",
      "hospital",
      "clinic",
      "dental",
      "gym",
      "fitness",
      "cult.fit",
      "yoga",
    ],
    categoryNames: ["fitness", "health"],
  },
  {
    keywords: ["electricity", "bescom", "airtel", "jio", "vi", "broadband", "wifi", "gas", "bill", "bills", "recharge"],
    categoryNames: ["bills & utilities"],
  },
  {
    keywords: ["netflix", "spotify", "prime", "hotstar", "pvr", "inox", "bookmyshow", "cinema"],
    categoryNames: ["entertainment"],
  },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Whole-word keyword matcher. A trailing `*` makes it a prefix match
 * (`educat*` matches "Education"). Prevents substring false positives such as
 * `auto` in "Automobile" or `eat` in "Great".
 */
function keywordRegex(keywords: string[]): RegExp {
  const parts = keywords.map((kw) => {
    const prefix = kw.endsWith("*");
    const body = escapeRegExp(prefix ? kw.slice(0, -1) : kw).replace(/\s+/g, "\\s+");
    return prefix ? `${body}` : `${body}(?![\\p{L}\\p{N}])`;
  });
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${parts.join("|")})`, "iu");
}

const COMPILED_CATEGORY_RULES = KEYWORD_CATEGORY_RULES.map((rule) => ({
  pattern: keywordRegex(rule.keywords),
  categoryNames: rule.categoryNames,
}));

const COMPILED_BANKS = KNOWN_BANKS.map((bank) => ({
  ...bank,
  pattern: keywordRegex([bank.keyword]),
}));

/** Generic titles that carry no payee identity (never used as hint keys). */
export const GENERIC_PAYEE_TITLES = new Set(["UPI payment", "Bank transaction"]);

/** Alert says the payment did not go through. */
const NOT_COMPLETED_RE =
  /\b(?:declined|failed|reversed|unsuccessful|not\s+successful|not\s+processed|rejected)\b/i;
/** OTP / authentication texts mention amounts but are not transactions. */
const OTP_RE = /\b(?:OTP|one[\s-]time\s+password|verification\s+code)\b/i;

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function toLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeBankHintKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Strips marketing/EMI promos, helpline lines, limits, and URLs so false numbers are ignored. */
function stripEmailBoilerplate(input: string): string {
  return input
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/Available\s+Limit\s*:\s*(?:INR|Rs\.?|₹)\s*[\d,]+(?:\.\d{1,2})?\.?/gi, " ")
    .replace(/Avl\.?\s*(?:Bal|Lmt|Limit)\s*:?\s*(?:INR|Rs\.?|₹)?\s*[\d,]+(?:\.\d{1,2})?\.?/gi, " ")
    .replace(/Minimum\s+Booking\s+Amount\s*:\s*(?:INR|Rs\.?|₹)\s*[\d,]+(?:\.\d{1,2})?\.?/gi, " ")
    .replace(/purchases\s+of\s+(?:INR|Rs\.?|₹)\s*[\d,]+(?:\.\d{1,2})?\s+and\s+above[^.\n]*\.?/gi, " ")
    .replace(/In\s+case\s+you\s+have\s+not\s+authorized[^]*?(?=(?:The\s+transaction\s+on\s+your|Rs\.?\s*[\d,]|INR\s*[\d,]|Dear\s+Cardholder|$))/gi, " ")
    .replace(/Trxn\.?\s*not\s+done\s+by\s+you\?[^]*?(?=(?:The\s+transaction\s+on\s+your|Rs\.?\s*[\d,]|INR\s*[\d,]|Dear\s+Cardholder|SBI\s+Card\s+Transaction|$))/gi, " ")
    .replace(/If\s+not\s+you,\s*(?:please\s+)?(?:call|sms|report|dial)[^\n]*/gi, " ");
}

const STANDALONE_NOISE_RE =
  /https?:\/\/|\b(?:available\s+limit|avl\.?\s*(?:bal|lmt|limit)|minimum\s+booking|upi\s+transaction\s+id|amazon\s+reference\s+id|phonepe\s+transaction\s+id|google\s+transaction\s+id|order\s+id|help\s*(?:&|and)\s*faqs|dear\s+cardholder|transaction\s+alert|sms\s+block|call\s+1800|unsubscribe|trxn)\b|\S+@\S+\.\S+|^(?:to\s+me|inbox|subject:?)$/i;

const EMAIL_HEADER_DATE_RE =
  /^(?:mon|tue|wed|thu|fri|sat|sun),\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i;

function isDateLikeToken(raw: string): boolean {
  const s = raw.trim();
  if (/^\d{1,2}[-/]\d{1,2}(?:[-/]\d{2,4})?$/.test(s)) return true;
  if (/^\d{1,2}[-\s]+[A-Za-z]+(?:[-\s,]+\d{2,4})?$/.test(s)) return true;
  if (/^[A-Za-z]+\s+\d{1,2}(?:,?\s+\d{2,4})?$/.test(s)) return true;
  if (/^(?:today|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i.test(s)) {
    return true;
  }
  return !/[A-Za-z]{2,}/.test(s);
}

/**
 * Fallback payee extractor for alerts that use `on <MERCHANT>` after the date,
 * such as `spent using ICICI Bank Card XX1004 on 11-Dec-26 on AMAZON PAY IN G.`.
 */
function extractOnPayee(chunk: string): string {
  const re =
    /\bon\s+(?!your\s|a\/c\s|account\s|card\s)([^.\n]+?)(?=\s+(?:on|via|for|ref|using|from|with|is|avail|avl)\b|\.|,|\n|$)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(chunk)) !== null) {
    const candidate = match[1].trim();
    if (!candidate || isDateLikeToken(candidate)) continue;
    return candidate;
  }
  return "";
}

function isLikelyStandaloneNote(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 3 || trimmed.length > 140) return false;
  if (OTP_RE.test(trimmed) || NOT_COMPLETED_RE.test(trimmed)) return false;
  if (STANDALONE_NOISE_RE.test(trimmed) || EMAIL_HEADER_DATE_RE.test(trimmed)) {
    return false;
  }
  if (/\b(?:a\/c|acct|card\s+ending|ending\s+\d{4})\b/i.test(trimmed)) return false;
  return true;
}

function parseBankDate(raw: string | undefined, referenceDate: Date): string {
  if (!raw) return toLocalIso(referenceDate);
  const trimmed = raw.trim();

  // dd-mm-yyyy or dd/mm/yyyy or dd/mm/yy
  const numMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(trimmed);
  if (numMatch) {
    const day = Number.parseInt(numMatch[1], 10);
    const month = Number.parseInt(numMatch[2], 10);
    let year = Number.parseInt(numMatch[3], 10);
    if (numMatch[3].length === 2) {
      year += 2000;
    }
    const candidate = new Date(year, month - 1, day);
    if (
      candidate.getFullYear() === year &&
      candidate.getMonth() === month - 1 &&
      candidate.getDate() === day
    ) {
      return toLocalIso(candidate);
    }
  }

  // dd MMM yyyy / dd-MMM-yy
  const alphaMatch = /^(\d{1,2})[-\s]+([A-Za-z]+)[-\s,]+(\d{2,4})$/.exec(
    trimmed,
  );
  if (alphaMatch) {
    const day = Number.parseInt(alphaMatch[1], 10);
    const monthIdx = MONTHS[alphaMatch[2].toLowerCase()];
    let year = Number.parseInt(alphaMatch[3], 10);
    if (alphaMatch[3].length === 2) year += 2000;
    if (monthIdx !== undefined) {
      const candidate = new Date(year, monthIdx, day);
      if (candidate.getDate() === day && candidate.getMonth() === monthIdx) {
        return toLocalIso(candidate);
      }
    }
  }

  // MMM dd, yyyy (e.g. "Dec 9, 2026")
  const monthFirstFullMatch = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{2,4})$/.exec(
    trimmed,
  );
  if (monthFirstFullMatch) {
    const monthIdx = MONTHS[monthFirstFullMatch[1].toLowerCase()];
    const day = Number.parseInt(monthFirstFullMatch[2], 10);
    let year = Number.parseInt(monthFirstFullMatch[3], 10);
    if (monthFirstFullMatch[3].length === 2) year += 2000;
    if (monthIdx !== undefined) {
      const candidate = new Date(year, monthIdx, day);
      if (candidate.getDate() === day && candidate.getMonth() === monthIdx) {
        return toLocalIso(candidate);
      }
    }
  }

  // MMM dd (from email header preview)
  const headerMatch = /^([A-Za-z]+)\s+(\d{1,2})$/.exec(trimmed);
  if (headerMatch) {
    const monthIdx = MONTHS[headerMatch[1].toLowerCase()];
    const day = Number.parseInt(headerMatch[2], 10);
    if (monthIdx !== undefined) {
      let year = referenceDate.getFullYear();
      const candidate = new Date(year, monthIdx, day);
      if (candidate > referenceDate) {
        year -= 1;
      }
      const resolved = new Date(year, monthIdx, day);
      if (resolved.getDate() === day) {
        return toLocalIso(resolved);
      }
    }
  }

  return toLocalIso(referenceDate);
}

/** Cleans raw bank payee tokens (e.g. `Upi Faraaz Rahman` -> `Faraaz Rahman`, `ZARA0841955` -> `ZARA`). */
export function cleanMerchantPayee(raw: string): string {
  let cleaned = raw
    .trim()
    .replace(/^(?:upi|vpa|vps|pos|imps|neft)[/\s:-]+/i, "")
    .replace(/\s+is\s+(?:approved|declined|successful|completed|failed)\.?$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  // Strip trailing purely numeric POS store/terminal IDs on alphabetic brands (`ZARA0841955` -> `ZARA`)
  const trailingDigits = /^([A-Za-z&.'\s-]{3,}?)\s*\d{4,}$/.exec(cleaned);
  if (trailingDigits) {
    cleaned = trailingDigits[1].trim();
  }

  // Raw UPI handles (`xyz@okaxis`, `M22zrep1xfnp6`) carry no readable payee.
  if (
    cleaned.includes("@") ||
    (!cleaned.includes(" ") &&
      cleaned.length >= 8 &&
      /\d/.test(cleaned) &&
      /[a-z]/i.test(cleaned))
  ) {
    return "UPI payment";
  }

  // Expand CamelCase merchant identifiers (`FashnearTechnologies` -> `Fashnear Technologies`)
  if (!cleaned.includes(" ") && /[a-z][A-Z]/.test(cleaned)) {
    cleaned = cleaned.replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  }

  return cleaned.slice(0, 120) || "Bank transaction";
}

function formatReceiptName(raw: string): string {
  const cleaned = cleanMerchantPayee(raw);
  if (
    cleaned.includes(" ") &&
    !/[a-z]/.test(cleaned) &&
    /[A-Z]{2,}/.test(cleaned)
  ) {
    return cleaned
      .split(" ")
      .map((word) =>
        word.length > 1
          ? `${word[0].toUpperCase()}${word.slice(1).toLowerCase()}`
          : word,
      )
      .join(" ");
  }
  return cleaned;
}

function detectBankLabel(text: string, rawAccountPhrase?: string): string | null {
  const source = `${rawAccountPhrase ?? ""} ${text}`.toLowerCase();
  for (const bank of COMPILED_BANKS) {
    if (bank.pattern.test(source)) {
      return source.includes("credit card") || source.includes("card")
        ? `${bank.label} Card`
        : bank.label;
    }
  }
  if (rawAccountPhrase) {
    const clean = rawAccountPhrase.replace(/\s+/g, " ").trim();
    if (clean.length > 0 && clean.length <= 40) return clean;
  }
  return null;
}

function resolveAccountMatch(
  accounts: AccountRecord[],
  bankLabel: string | null,
  last4: string | null,
  preferredType: AccountType,
  hints?: Partial<BankImportHints>,
): {
  matchedAccountId: string;
  accountMatchConfidence: ParsedBankAlert["accountMatchConfidence"];
} {
  const active = accounts.filter((a) => !a.archived);
  if (active.length === 0) {
    return { matchedAccountId: "", accountMatchConfidence: "none" };
  }

  // 1. User-remembered mapping by card/account last-4 digits
  if (last4 && hints?.accountByLast4?.[last4]) {
    const remembered = active.find((a) => a.id === hints.accountByLast4?.[last4]);
    if (remembered) {
      return {
        matchedAccountId: remembered.id,
        accountMatchConfidence: "remembered",
      };
    }
  }

  // 2. User-remembered mapping by normalized bank name
  const bankKey = bankLabel ? normalizeBankHintKey(bankLabel) : "";
  if (bankKey && hints?.accountByBank?.[bankKey]) {
    const remembered = active.find((a) => a.id === hints.accountByBank?.[bankKey]);
    if (remembered) {
      return {
        matchedAccountId: remembered.id,
        accountMatchConfidence: "remembered",
      };
    }
  }

  // 3. Exact last-4 digits in account name (e.g. "IndusInd 7420" or "SBI 7093")
  if (last4) {
    const byDigits = active.find((a) => a.name.includes(last4));
    if (byDigits) {
      return { matchedAccountId: byDigits.id, accountMatchConfidence: "exact" };
    }
  }

  // 4. Bank keyword match in account name (preferring matching type e.g. card)
  if (bankLabel) {
    const lowerBank = bankLabel.toLowerCase();
    const matchedBank = COMPILED_BANKS.find((b) => b.pattern.test(lowerBank));
    const token = matchedBank?.keyword ?? lowerBank.split(" ")[0];
    if (token && token.length >= 3) {
      const tokenPattern = matchedBank?.pattern ?? keywordRegex([token]);
      const bankCandidates = active.filter((a) => tokenPattern.test(a.name));
      if (bankCandidates.length > 0) {
        const sameType = bankCandidates.find(
          (a) => a.type === preferredType,
        );
        return {
          matchedAccountId: (sameType ?? bankCandidates[0]).id,
          accountMatchConfidence: "bank",
        };
      }
    }
  }

  // 5. Fallback to user's default account, else same account type, else first active
  const defaultAccount = active.find((a) => a.is_default);
  const byType = active.find((a) => a.type === preferredType);
  return {
    matchedAccountId: (defaultAccount ?? byType ?? active[0]).id,
    accountMatchConfidence: "fallback",
  };
}

/**
 * Key used to remember payee -> category. Uses the parsed title, or the raw
 * payee when the title is generic (`UPI payment`), so different UPI handles
 * don't share one learned category.
 */
export function payeeHintKey(title: string, rawPayee: string): string {
  const source = GENERIC_PAYEE_TITLES.has(title)
    ? rawPayee.replace(/^(?:upi|vpa|vps|pos|imps|neft)[/\s:-]+/i, "")
    : title || rawPayee;
  return normalizeBankHintKey(source);
}

function resolveSuggestedCategory(
  categories: CategoryRecord[],
  kind: Exclude<TransactionKind, "transfer">,
  title: string,
  rawPayee: string,
  hints?: Partial<BankImportHints>,
): {
  suggestedCategoryId: string;
  categoryConfidence: ParsedBankAlert["categoryConfidence"];
} {
  const kindCats = categories.filter((c) => c.kind === kind);
  if (kindCats.length === 0) {
    return { suggestedCategoryId: "", categoryConfidence: "fallback" };
  }

  const payeeKey = payeeHintKey(title, rawPayee);
  if (payeeKey && hints?.categoryByPayee?.[payeeKey]) {
    const hinted = kindCats.find((c) => c.id === hints.categoryByPayee?.[payeeKey]);
    if (hinted) {
      return {
        suggestedCategoryId: hinted.id,
        categoryConfidence: "remembered",
      };
    }
  }

  const haystack = `${title} ${rawPayee}`;
  for (const rule of COMPILED_CATEGORY_RULES) {
    if (rule.pattern.test(haystack)) {
      for (const catName of rule.categoryNames) {
        const matchedCat = kindCats.find(
          (c) =>
            c.name.trim().toLowerCase() === catName ||
            c.name.trim().toLowerCase().includes(catName),
        );
        if (matchedCat) {
          return {
            suggestedCategoryId: matchedCat.id,
            categoryConfidence: "keyword",
          };
        }
      }
    }
  }

  const otherCat = kindCats.find((c) => c.name.trim().toLowerCase() === "other");
  return {
    suggestedCategoryId: otherCat?.id ?? kindCats[0].id,
    categoryConfidence: "fallback",
  };
}

/** `11:19:26 pm` / `23:19` -> `23:19:26` (24h). Null when absent/invalid. */
function parseBankTime(raw: string | undefined): string | null {
  if (!raw) return null;
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(raw.trim());
  if (!m) return null;
  let hours = Number.parseInt(m[1], 10);
  const minutes = Number.parseInt(m[2], 10);
  const seconds = m[3] ? Number.parseInt(m[3], 10) : 0;
  const meridiem = m[4]?.toLowerCase();
  if (meridiem === "pm" && hours < 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":");
}

/** cyrb53: fast, well-distributed 53-bit string hash (hex). */
function hashString(input: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

export function buildAlertFingerprint(parts: {
  bankLabel: string | null;
  last4: string | null;
  kind: string;
  amount: number;
  occurredOn: string;
  occurredAt: string | null;
  rawPayee: string;
}): string {
  const payeeKey = normalizeBankHintKey(
    parts.rawPayee.replace(/^(?:upi|vpa|vps|pos|imps|neft)[/\s:-]+/i, ""),
  ).slice(0, 24);
  const bankKey = parts.bankLabel ? normalizeBankHintKey(parts.bankLabel) : "";
  return `ba1-${hashString(
    [
      bankKey,
      parts.last4 ?? "",
      parts.kind,
      parts.amount.toFixed(2),
      parts.occurredOn,
      parts.occurredAt ?? "",
      payeeKey,
    ].join("|"),
  )}`;
}

function parseAmount(raw: string): number {
  const numeric = Number.parseFloat(raw.replace(/,/g, ""));
  return Number.isFinite(numeric) ? Math.round(numeric * 100) / 100 : 0;
}

function buildDescription(
  bankLabel: string | null,
  last4: string | null,
  rawPayee: string,
  extraParts?: string[],
): string {
  const parts: string[] = [];
  if (bankLabel && last4) parts.push(`${bankLabel} ••••${last4}`);
  else if (bankLabel) parts.push(bankLabel);
  else if (last4) parts.push(`Account ••••${last4}`);
  if (rawPayee.trim()) parts.push(rawPayee.trim());
  if (extraParts) {
    for (const part of extraParts) {
      const clean = part.trim();
      if (clean && !parts.includes(clean)) parts.push(clean);
    }
  }
  return parts.join(" · ").slice(0, 480);
}

const RECEIPT_SECTION_LABELS = new Set([
  "paid to",
  "received from",
  "refund from",
  "paid from",
  "credited to",
  "deposited to",
  "upi transaction id",
  "google transaction id",
  "phonepe transaction id",
  "paytm reference id",
  "amazon reference id",
  "transaction id",
  "order id",
  "date and time",
  "help & faqs",
  "help and faqs",
]);

function splitDateTimeLine(
  rawLine: string | undefined,
  referenceDate: Date,
): { occurredOn: string; occurredAt: string | null } {
  if (!rawLine) {
    return { occurredOn: toLocalIso(referenceDate), occurredAt: null };
  }
  const m =
    /^(.*?)(?:,|\s+at)?\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?)$/i.exec(
      rawLine.trim(),
    );
  if (m) {
    const datePart = m[1].replace(/,\s*$/, "").trim();
    return {
      occurredOn: parseBankDate(datePart, referenceDate),
      occurredAt: parseBankTime(m[2]),
    };
  }
  return {
    occurredOn: parseBankDate(rawLine, referenceDate),
    occurredAt: null,
  };
}

function extractBankAlertsFromText(
  cleanedInput: string,
  options: BankAlertParseOptions,
  meta: {
    referenceDate: Date;
    todayIso: string;
    fallbackOccurredAt?: string | null;
    senderLabel?: string | null;
  },
): { candidates: Omit<ParsedBankAlert, "id">[]; unmatchedChunks: string[] } {
  const { referenceDate, todayIso } = meta;
  const candidates: Omit<ParsedBankAlert, "id">[] = [];
  const unmatchedChunks: string[] = [];
  const consumedSpans: [number, number][] = [];

  const isConsumed = (start: number, end: number) =>
    consumedSpans.some(([s, e]) => start < e && end > s);

  const pushCandidate = (params: {
    start: number;
    end: number;
    snippet: string;
    bankPhrase?: string;
    last4: string | null;
    kind: Exclude<TransactionKind, "transfer">;
    amount: number;
    occurredOn: string;
    occurredAt?: string | null;
    rawPayee: string;
    titleOverride?: string;
    descriptionPayee?: string;
    descriptionExtra?: string[];
  }) => {
    if (params.amount <= 0 || params.amount > 1_000_000_000) return;
    consumedSpans.push([params.start, params.end]);

    const bankLabel = detectBankLabel(params.snippet, params.bankPhrase);
    const preferredAccountType: AccountType =
      `${params.bankPhrase ?? ""} ${params.snippet}`.toLowerCase().includes("card")
        ? "card"
        : `${params.bankPhrase ?? ""} ${params.snippet}`.toLowerCase().includes("upi") &&
            !params.last4
          ? "upi_wallet"
          : "bank";

    const cleanedPayee = cleanMerchantPayee(params.rawPayee);
    const title = params.titleOverride?.trim()
      ? params.titleOverride.trim().slice(0, 120)
      : cleanedPayee;
    const accountMatch = resolveAccountMatch(
      options.accounts,
      bankLabel,
      params.last4,
      preferredAccountType,
      options.hints,
    );
    const catMatch = resolveSuggestedCategory(
      options.categories,
      params.kind,
      title,
      params.rawPayee,
      options.hints,
    );

    const occurredAt = params.occurredAt ?? meta.fallbackOccurredAt ?? null;
    candidates.push({
      sourceKind: "bank_alert",
      senderLabel: meta.senderLabel ?? null,
      suggestedCustomCategoryName: null,
      fingerprint: buildAlertFingerprint({
        bankLabel,
        last4: params.last4,
        kind: params.kind,
        amount: params.amount,
        occurredOn: params.occurredOn,
        occurredAt,
        rawPayee: params.rawPayee,
      }),
      occurredAt,
      dateIssue: params.occurredOn > todayIso ? "future" : null,
      sourceSnippet: params.snippet.trim().slice(0, 260),
      bankLabel,
      last4: params.last4,
      preferredAccountType,
      kind: params.kind,
      amount: params.amount,
      occurredOn: params.occurredOn,
      rawPayee: params.rawPayee.trim(),
      title,
      description: buildDescription(
        bankLabel,
        params.last4,
        params.descriptionPayee ?? params.rawPayee,
        params.descriptionExtra,
      ),
      ...accountMatch,
      ...catMatch,
    });
  };

  let m: RegExpExecArray | null;

  // 0. Structured UPI app / Amazon Pay Transaction Details receipt blocks
  const receiptHeaderRe =
    /(?:^|\n)[ \t]*(Paid successfully|Payment successful|Sent successfully|Money sent|Received successfully|Money received|Refund successful|Refunded|Payment failed|Payment declined)[ \t]*[\s:]+(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/gi;
  const receiptHeaders: {
    start: number;
    afterHeader: number;
    status: string;
    amount: number;
  }[] = [];
  while ((m = receiptHeaderRe.exec(cleanedInput)) !== null) {
    const leadingOffset = m[0].startsWith("\n") ? 1 : 0;
    receiptHeaders.push({
      start: m.index + leadingOffset,
      afterHeader: m.index + m[0].length,
      status: m[1].toLowerCase(),
      amount: parseAmount(m[2]),
    });
  }

  for (let i = 0; i < receiptHeaders.length; i++) {
    const header = receiptHeaders[i];
    const nextReceiptStart =
      i + 1 < receiptHeaders.length
        ? receiptHeaders[i + 1].start
        : cleanedInput.length;
    const rawSlice = cleanedInput.slice(header.afterHeader, nextReceiptStart);

    // Stop cleanly before any separate SMS/email alert, or right after Help & FAQs footer
    const nextAlertMatch =
      /(?:^|\n)\s*(?:The transaction on your|Dear Cardholder|SBI Card Transaction)/i.exec(
        rawSlice,
      );
    const bodyLimit = nextAlertMatch ? nextAlertMatch.index : rawSlice.length;
    const footerMatch = /(?:^|\n)\s*Help\s*(?:&|and)\s*FAQs[^\n]*/i.exec(
      rawSlice.slice(0, bodyLimit),
    );
    const boundedEnd = footerMatch
      ? header.afterHeader + footerMatch.index + footerMatch[0].length
      : header.afterHeader + bodyLimit;
    const bodyText = rawSlice.slice(
      0,
      footerMatch ? footerMatch.index : bodyLimit,
    );

    const lines = bodyText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const hasReceiptSection = lines.some((line) =>
      RECEIPT_SECTION_LABELS.has(line.toLowerCase()),
    );
    if (!hasReceiptSection) continue;

    if (header.status.includes("failed") || header.status.includes("declined")) {
      consumedSpans.push([header.start, boundedEnd]);
      continue;
    }

    const preSectionLines: string[] = [];
    const sections = new Map<string, string[]>();
    let currentSection: string | null = null;

    for (const line of lines) {
      const normalizedLabel = line.toLowerCase();
      if (RECEIPT_SECTION_LABELS.has(normalizedLabel)) {
        currentSection = normalizedLabel;
        if (!sections.has(currentSection)) sections.set(currentSection, []);
        continue;
      }
      if (!currentSection) {
        if (!/^(?:transaction details?|completed|successful)$/i.test(line)) {
          preSectionLines.push(line);
        }
      } else {
        sections.get(currentSection)!.push(line);
      }
    }

    const note = preSectionLines[0] ?? "";
    const counterpartyLines =
      sections.get("paid to") ??
      sections.get("received from") ??
      sections.get("refund from") ??
      [];
    const vpaRe = /^[^\s@]+@[a-z0-9._-]+$/i;
    const counterpartyVpa = counterpartyLines.find((line) => vpaRe.test(line));
    const counterpartyNonVpa = counterpartyLines.filter(
      (line) => !vpaRe.test(line),
    );
    if (
      counterpartyNonVpa.length >= 2 &&
      /^[A-Z]{1,3}$/.test(counterpartyNonVpa[0])
    ) {
      counterpartyNonVpa.shift();
    }
    const rawPayee =
      counterpartyNonVpa[0] ?? counterpartyVpa ?? "Bank transaction";

    const accountLines =
      sections.get("paid from") ??
      sections.get("credited to") ??
      sections.get("deposited to") ??
      [];
    let last4: string | null = null;
    for (const line of accountLines) {
      const maskMatch =
        /(?:\*{2,}|x{2,}|•{2,}|ending(?:\s+with)?\s*)(\d{3,4})\b/i.exec(line);
      if (maskMatch) {
        last4 = maskMatch[1];
        break;
      }
    }

    const accountTextLines = accountLines.filter(
      (line) =>
        !vpaRe.test(line) && !/^(?:\*{2,}|x{2,}|•{2,})\d{3,4}$/i.test(line),
    );
    const knownBankLine = accountTextLines.find((line) =>
      COMPILED_BANKS.some((bank) => bank.pattern.test(line)),
    );
    const bankPhrase =
      knownBankLine ?? (accountTextLines.join(" ").trim() || undefined);

    const refId = (
      sections.get("upi transaction id") ??
      sections.get("google transaction id") ??
      sections.get("phonepe transaction id") ??
      sections.get("transaction id") ??
      []
    )[0];

    const dateTimeLine = (sections.get("date and time") ?? [])[0];
    const { occurredOn, occurredAt } = splitDateTimeLine(
      dateTimeLine,
      referenceDate,
    );

    const kind: Exclude<TransactionKind, "transfer"> =
      header.status.includes("received") || header.status.includes("refund")
        ? "income"
        : "expense";

    const formattedPayee = formatReceiptName(rawPayee);
    const snippet = cleanedInput.slice(header.start, boundedEnd);
    pushCandidate({
      start: header.start,
      end: boundedEnd,
      snippet,
      bankPhrase,
      last4,
      kind,
      amount: header.amount,
      occurredOn,
      occurredAt,
      rawPayee,
      titleOverride: note || formattedPayee,
      descriptionPayee: formattedPayee,
      descriptionExtra: [
        counterpartyVpa ?? "",
        refId ? `UPI Ref ${refId}` : "",
      ].filter(Boolean),
    });
  }

  // 1. IndusInd / "transaction on your <Bank> ending <last4> for INR <amt> on <date> ... at <payee>"
  const indusIndRe =
    /The transaction on your\s+([^.\n]+?)\s+ending\s+(\d{4})\s+for\s+(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)\s+on\s+(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})(?:\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?))?\s+at\s+([^.\n]+?)(?:\s+is\s+(Approved|Declined|Successful|Failed)|\.|\n|$)/gi;
  while ((m = indusIndRe.exec(cleanedInput)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (isConsumed(start, end)) continue;
    const status = (m[7] ?? "Approved").toLowerCase();
    if (status === "declined" || status === "failed") {
      consumedSpans.push([start, end]);
      continue;
    }

    pushCandidate({
      start,
      end,
      snippet: m[0],
      bankPhrase: m[1],
      last4: m[2],
      kind: "expense",
      amount: parseAmount(m[3]),
      occurredOn: parseBankDate(m[4], referenceDate),
      occurredAt: parseBankTime(m[5]),
      rawPayee: m[6],
    });
  }

  // 2. SBI Card / "<curr><amt> spent/credited on your <Bank> ending <last4> at <payee> on <date>"
  const sbiRe =
    /(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)\s+(spent|debited|credited|paid|received)\s+on\s+(?:your\s+)?([^\n]+?)\s+ending\s+(\d{4})\s+at\s+([^\n]+?)\s+on\s+(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/gi;
  while ((m = sbiRe.exec(cleanedInput)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (isConsumed(start, end)) continue;
    const tail = cleanedInput.slice(end, end + 60).split(/[.\n]/)[0] ?? "";
    if (NOT_COMPLETED_RE.test(`${m[0]} ${tail}`)) {
      consumedSpans.push([start, end]);
      continue;
    }
    const verb = m[2].toLowerCase();
    const kind = verb === "credited" || verb === "received" ? "income" : "expense";

    pushCandidate({
      start,
      end,
      snippet: m[0],
      bankPhrase: m[3],
      last4: m[4],
      kind,
      amount: parseAmount(m[1]),
      occurredOn: parseBankDate(m[6], referenceDate),
      rawPayee: m[5],
    });
  }

  // 3. Generic Indian bank / UPI SMS blocks for remaining unconsumed chunks
  let unconsumed = "";
  let cursor = 0;
  for (const [s, e] of [...consumedSpans].sort((a, b) => a[0] - b[0])) {
    if (s > cursor) unconsumed += `${cleanedInput.slice(cursor, s)}\n`;
    cursor = Math.max(cursor, e);
  }
  if (cursor < cleanedInput.length) {
    unconsumed += cleanedInput.slice(cursor);
  }

  // Split into paragraphs first so OTP / declined wording is judged on the
  // whole message, then split paragraphs holding several alerts per amount.
  const lines = unconsumed
    .split(/\n{2,}/)
    .filter((paragraph) => !OTP_RE.test(paragraph) && !NOT_COMPLETED_RE.test(paragraph))
    .flatMap((paragraph) =>
      paragraph.split(
        /(?=(?:INR|Rs\.?|₹)\s*[\d,]+(?:\.\d{1,2})?\s+(?:debited|credited|spent|paid|sent|withdrawn|received))/gi,
      ),
    )
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  for (const chunk of lines) {
    if (OTP_RE.test(chunk) || NOT_COMPLETED_RE.test(chunk)) continue;

    const amtMatch =
      /(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)\s+(?:has\s+been\s+|is\s+)?(debited|credited|spent|paid|sent|withdrawn|received|refunded|deposited)|(debited|credited|spent|paid|sent|withdrawn|received|deposited)\s+(?:with\s+|by\s+|for\s+|of\s+)?(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(
        chunk,
      );
    if (!amtMatch) {
      unmatchedChunks.push(chunk);
      continue;
    }

    const amount = parseAmount(amtMatch[1] ?? amtMatch[4] ?? "0");
    if (amount <= 0) {
      unmatchedChunks.push(chunk);
      continue;
    }

    const fullChunkLower = chunk.toLowerCase();
    const kind: Exclude<TransactionKind, "transfer"> =
      /\b(credited|received|refund|refunded|cashback|deposited)\b/i.test(
        amtMatch[2] ?? amtMatch[3] ?? fullChunkLower,
      )
        ? "income"
        : "expense";

    const acctMatch =
      /(?:ending(?:\s+with)?|a\/c(?:\s*no\.?)?|acct(?:\s*no\.?)?|account(?:\s*no\.?)?|card(?:\s*no\.?)?)\s*(?:no\.?\s*)?(?:x+|\*+)?(\d{3,4})\b/i.exec(
        chunk,
      );
    const last4 = acctMatch?.[1] ?? null;

    const dateMatch =
      /\bon\s+(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[-\s]+[A-Za-z]+[-\s,]+\d{2,4})\b/i.exec(
        chunk,
      );
    const occurredOn = parseBankDate(dateMatch?.[1], referenceDate);
    const timeMatch = /\b(\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?)(?![\d:])/i.exec(chunk);

    const payeeRe =
      kind === "income"
        ? /\b(?:from|by|via|vpa)\s+(?!your\s|a\/c\s|account\s)([^.\n]+?)(?:\s+(?:on|to|via|for|ref|using|with|is|avail|avl)\b|\.|,|\n|$)/i
        : /\b(?:at|to|merchant|vpa)\s+(?!your\s|a\/c\s|account\s)([^.\n]+?)(?:\s+(?:on|via|for|ref|using|from|with|is|avail|avl)\b|\.|,|\n|$)/i;
    const payeeMatch = payeeRe.exec(chunk);
    const rawPayee =
      payeeMatch?.[1]?.trim() || extractOnPayee(chunk) || "Bank transaction";

    pushCandidate({
      start: 0,
      end: 0,
      snippet: chunk,
      last4,
      kind,
      amount,
      occurredOn,
      occurredAt: parseBankTime(timeMatch?.[1]),
      rawPayee,
    });
  }

  return { candidates, unmatchedChunks };
}

const NOTE_INCOME_PREFIX_RE = /^\s*\+/;
const NOTE_INCOME_WORD_RE =
  /\b(?:credited|received|refund|refunded|cashback|salary|reimbursed?)\b/i;

function parseWhatsAppNote(
  rawBody: string,
  options: BankAlertParseOptions,
  meta: {
    sender: string | null;
    occurredOn: string;
    occurredAt: string | null;
    isFuture: boolean;
    todayIso: string;
    referenceDate: Date;
  },
): Omit<ParsedBankAlert, "id"> | null {
  const singleLine = rawBody.replace(/\s+/g, " ").trim();
  if (!singleLine) return null;

  const isIncomePrefix = NOTE_INCOME_PREFIX_RE.test(singleLine);
  const workingBody = isIncomePrefix ? singleLine.replace(/^\s*\+\s*/, "") : singleLine;
  const kind: Exclude<TransactionKind, "transfer"> =
    isIncomePrefix || NOTE_INCOME_WORD_RE.test(workingBody) ? "income" : "expense";

  const noteRefDate = meta.sender
    ? isoToLocalDate(meta.occurredOn)
    : meta.referenceDate;

  const parsed = parseQuickExpense(workingBody, {
    categories: options.categories,
    accounts: options.accounts,
    hints: options.quickHints,
    defaultAccountId: options.defaultAccountId,
    referenceDate: noteRefDate,
  });

  if (parsed.amount === null || parsed.amount <= 0 || parsed.amount > 1_000_000_000) {
    return null;
  }

  const fallbackTagTitle = parsed.unmatchedHashtag
    ? toCategoryName(parsed.unmatchedHashtag)
    : "";
  const title = (parsed.title || fallbackTagTitle).slice(0, 120).trim();
  if (!title) return null;

  // Bare numbers without any descriptive words or explicit #tag aren't notes.
  if (
    !/[A-Za-z]{2,}/.test(title) &&
    parsed.categoryMatchType !== "hashtag" &&
    !parsed.unmatchedHashtag
  ) {
    return null;
  }

  const occurredOn = parsed.dateMatched ? parsed.occurredOn : meta.occurredOn;
  const dateIssue: ParsedBankAlert["dateIssue"] =
    occurredOn > meta.todayIso || (!parsed.dateMatched && meta.isFuture)
      ? "future"
      : null;

  const matchedAccountId = parsed.account?.id ?? "";
  const accountMatchConfidence: ParsedBankAlert["accountMatchConfidence"] =
    parsed.accountMatchType === "mention"
      ? "exact"
      : parsed.account
        ? "fallback"
        : "none";

  let suggestedCategoryId = "";
  let categoryConfidence: ParsedBankAlert["categoryConfidence"] = "fallback";
  let suggestedCustomCategoryName: string | null = null;

  if (kind === "expense") {
    if (parsed.categoryMatchType === "hashtag" && parsed.category) {
      suggestedCategoryId = parsed.category.id;
      categoryConfidence = "remembered";
    } else if (parsed.unmatchedHashtag) {
      suggestedCustomCategoryName = toCategoryName(parsed.unmatchedHashtag);
      categoryConfidence = "keyword";
    } else {
      const ruleMatch = resolveSuggestedCategory(
        options.categories,
        "expense",
        title,
        title,
        options.hints,
      );
      if (ruleMatch.categoryConfidence !== "fallback") {
        suggestedCategoryId = ruleMatch.suggestedCategoryId;
        categoryConfidence = ruleMatch.categoryConfidence;
      } else if (
        parsed.category &&
        (parsed.categoryMatchType === "learned" ||
          parsed.categoryMatchType === "keyword")
      ) {
        suggestedCategoryId = parsed.category.id;
        categoryConfidence =
          parsed.categoryMatchType === "learned" ? "remembered" : "keyword";
      } else {
        suggestedCategoryId = ruleMatch.suggestedCategoryId;
        categoryConfidence = "fallback";
      }
    }
  } else {
    const incomeCats = options.categories.filter((c) => c.kind === "income");
    const tagQuery = parsed.unmatchedHashtag?.trim().toLowerCase();
    const matchedIncomeTag = tagQuery
      ? incomeCats.find(
          (c) =>
            c.name.trim().toLowerCase() === tagQuery ||
            c.name.trim().toLowerCase().startsWith(tagQuery),
        )
      : undefined;
    if (matchedIncomeTag) {
      suggestedCategoryId = matchedIncomeTag.id;
      categoryConfidence = "remembered";
    } else if (parsed.unmatchedHashtag) {
      suggestedCustomCategoryName = toCategoryName(parsed.unmatchedHashtag);
      categoryConfidence = "keyword";
    } else {
      const ruleMatch = resolveSuggestedCategory(
        options.categories,
        "income",
        title,
        title,
        options.hints,
      );
      suggestedCategoryId = ruleMatch.suggestedCategoryId;
      categoryConfidence = ruleMatch.categoryConfidence;
    }
  }

  return {
    sourceKind: "whatsapp_note",
    senderLabel: meta.sender,
    suggestedCustomCategoryName,
    fingerprint: buildAlertFingerprint({
      bankLabel: "whatsapp",
      last4: null,
      kind,
      amount: parsed.amount,
      occurredOn,
      occurredAt: meta.occurredAt,
      rawPayee: title,
    }),
    occurredAt: meta.occurredAt,
    dateIssue,
    sourceSnippet: singleLine.slice(0, 260),
    bankLabel: meta.sender ? "WhatsApp" : "Quick note",
    last4: null,
    preferredAccountType: parsed.account?.type ?? "bank",
    kind,
    amount: parsed.amount,
    occurredOn,
    rawPayee: title,
    title,
    description: parsed.description.slice(0, 480),
    matchedAccountId,
    accountMatchConfidence,
    suggestedCategoryId,
    categoryConfidence,
  };
}

/**
 * Parses one or multiple Indian bank SMS / email / UPI share-sheet / WhatsApp
 * alerts and casual expense notes into structured transaction candidates.
 */
export function parseBankAlerts(
  rawInput: string,
  options: BankAlertParseOptions,
): ParsedBankAlert[] {
  if (!rawInput.trim()) return [];

  const referenceDate = options.referenceDate ?? new Date();
  const todayIso = toLocalIso(referenceDate);
  const candidates: Omit<ParsedBankAlert, "id">[] = [];

  const waMessages = parseWhatsAppMessages(rawInput, referenceDate);
  if (waMessages.length > 0) {
    for (const msg of waMessages) {
      const cleanedBody = stripEmailBoilerplate(msg.body);
      const { candidates: alertHits } = extractBankAlertsFromText(
        cleanedBody,
        options,
        {
          referenceDate: isoToLocalDate(msg.occurredOn),
          todayIso,
          fallbackOccurredAt: msg.occurredAt,
          senderLabel: msg.sender,
        },
      );
      if (alertHits.length > 0) {
        candidates.push(...alertHits);
        continue;
      }
      if (OTP_RE.test(msg.body) || NOT_COMPLETED_RE.test(msg.body)) continue;
      const note = parseWhatsAppNote(msg.body, options, {
        sender: msg.sender,
        occurredOn: msg.occurredOn,
        occurredAt: msg.occurredAt,
        isFuture: msg.isFuture,
        todayIso,
        referenceDate,
      });
      if (note) candidates.push(note);
    }
  } else {
    const cleanedInput = stripEmailBoilerplate(rawInput);
    if (!cleanedInput.trim()) return [];

    const { candidates: alertHits, unmatchedChunks } =
      extractBankAlertsFromText(cleanedInput, options, {
        referenceDate,
        todayIso,
      });
    candidates.push(...alertHits);

    for (const chunk of unmatchedChunks) {
      for (const line of chunk.split(/\r?\n/)) {
        if (!isLikelyStandaloneNote(line)) continue;
        const note = parseWhatsAppNote(line, options, {
          sender: null,
          occurredOn: todayIso,
          occurredAt: null,
          isFuture: false,
          todayIso,
          referenceDate,
        });
        if (note) candidates.push(note);
      }
    }
  }

  // Deduplicate by fingerprint (includes the alert time, so two genuine
  // ₹150 payments at 11:19 pm and 11:42 pm stay separate). Gmail previews of
  // the same alert collapse; the longest snippet wins.
  const deduped: ParsedBankAlert[] = [];
  const seen = new Map<string, number>();

  for (const item of candidates) {
    const withId: ParsedBankAlert = { ...item, id: item.fingerprint };
    const existingIdx = seen.get(item.fingerprint);

    if (existingIdx === undefined) {
      seen.set(item.fingerprint, deduped.length);
      deduped.push(withId);
    } else if (item.sourceSnippet.length > deduped[existingIdx].sourceSnippet.length) {
      deduped[existingIdx] = withId;
    }
  }

  return deduped;
}
