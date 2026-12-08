import type { CategoryRecord } from "@/lib/types/finance";

export interface ParsedQuickExpense {
  amount: number | null;
  occurredOn: string;
  dateLabel: string;
  dateMatched: boolean;
  category: CategoryRecord | null;
  categoryMatchType: "hashtag" | "keyword" | "fallback";
  unmatchedHashtag: string | null;
  description: string;
  inlineNotes: string;
}

export interface ActiveHashtagMatch {
  query: string;
  start: number;
  end: number;
}

const MAX_AMOUNT = 1_000_000_000;

export function formatLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDaysLocal(base: Date, days: number): Date {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

function buildValidISODate(
  year: number,
  month: number,
  day: number,
): string | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }

  return formatLocalISODate(candidate);
}

function formatDateLabel(isoDate: string, referenceDate: Date): string {
  const todayIso = formatLocalISODate(referenceDate);
  if (isoDate === todayIso) return "Today";
  if (isoDate === formatLocalISODate(addDaysLocal(referenceDate, 1))) {
    return "Tomorrow";
  }
  if (isoDate === formatLocalISODate(addDaysLocal(referenceDate, -1))) {
    return "Yesterday";
  }
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function removeSpan(text: string, start: number, end: number): string {
  const before = text.slice(0, start);
  const after = text.slice(end);
  if (before && after && !/\s$/.test(before) && !/^\s/.test(after)) {
    return `${before} ${after}`;
  }
  return `${before}${after}`;
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function splitInlineNotes(rawInput: string): {
  mainText: string;
  inlineNotes: string;
} {
  const delimiterMatch = rawInput.match(/\s*(?:\/\/|\|)\s*/);
  if (!delimiterMatch || delimiterMatch.index === undefined) {
    return { mainText: rawInput, inlineNotes: "" };
  }
  const idx = delimiterMatch.index;
  return {
    mainText: rawInput.slice(0, idx),
    inlineNotes: rawInput.slice(idx + delimiterMatch[0].length).trim(),
  };
}

function extractDateToken(
  text: string,
  referenceDate: Date,
): { occurredOn: string; dateMatched: boolean; rest: string } {
  const todayIso = formatLocalISODate(referenceDate);

  // 1. Relative date keywords (with optional "date " prefix)
  const relativeRe =
    /(?:^|\s)((?:date\s+)?(today|tod|tomorrow|tom|yesterday|yest))(?=\s|$)/i;
  const relMatch = relativeRe.exec(text);
  if (relMatch && relMatch.index !== undefined) {
    const keyword = relMatch[2].toLowerCase();
    let offset = 0;
    if (keyword === "tomorrow" || keyword === "tom") offset = 1;
    else if (keyword === "yesterday" || keyword === "yest") offset = -1;

    const tokenStart = relMatch.index + (relMatch[0].length - relMatch[1].length);
    const tokenEnd = relMatch.index + relMatch[0].length;
    return {
      occurredOn: formatLocalISODate(addDaysLocal(referenceDate, offset)),
      dateMatched: true,
      rest: removeSpan(text, tokenStart, tokenEnd),
    };
  }

  // 2. ISO YYYY-MM-DD (with optional "date " prefix)
  const isoRe = /(?:^|\s)((?:date\s+)?(\d{4})-(\d{1,2})-(\d{1,2}))(?=\s|$)/i;
  const isoMatch = isoRe.exec(text);
  if (isoMatch && isoMatch.index !== undefined) {
    const valid = buildValidISODate(
      Number(isoMatch[2]),
      Number(isoMatch[3]),
      Number(isoMatch[4]),
    );
    if (valid) {
      const tokenStart =
        isoMatch.index + (isoMatch[0].length - isoMatch[1].length);
      const tokenEnd = isoMatch.index + isoMatch[0].length;
      return {
        occurredOn: valid,
        dateMatched: true,
        rest: removeSpan(text, tokenStart, tokenEnd),
      };
    }
  }

  // 3. DD/MM/YYYY or DD-MM-YYYY (with optional "date " prefix)
  const slashRe =
    /(?:^|\s)((?:date\s+)?(\d{1,2})[/-](\d{1,2})[/-](\d{4}))(?=\s|$)/i;
  const slashMatch = slashRe.exec(text);
  if (slashMatch && slashMatch.index !== undefined) {
    const valid = buildValidISODate(
      Number(slashMatch[4]),
      Number(slashMatch[3]),
      Number(slashMatch[2]),
    );
    if (valid) {
      const tokenStart =
        slashMatch.index + (slashMatch[0].length - slashMatch[1].length);
      const tokenEnd = slashMatch.index + slashMatch[0].length;
      return {
        occurredOn: valid,
        dateMatched: true,
        rest: removeSpan(text, tokenStart, tokenEnd),
      };
    }
  }

  // 4. DDMMYYYY 8-digit compact date (e.g. 19052000 or "date 19052000")
  const compactRe = /(?:^|\s)((?:date\s+)?(\d{2})(\d{2})(\d{4}))(?=\s|$)/gi;
  let compactMatch: RegExpExecArray | null;
  while ((compactMatch = compactRe.exec(text)) !== null) {
    const valid = buildValidISODate(
      Number(compactMatch[4]),
      Number(compactMatch[3]),
      Number(compactMatch[2]),
    );
    if (valid) {
      const tokenStart =
        compactMatch.index + (compactMatch[0].length - compactMatch[1].length);
      const tokenEnd = compactMatch.index + compactMatch[0].length;
      return {
        occurredOn: valid,
        dateMatched: true,
        rest: removeSpan(text, tokenStart, tokenEnd),
      };
    }
  }

  return { occurredOn: todayIso, dateMatched: false, rest: text };
}

export function matchExpenseCategory(
  query: string,
  expenseCategories: CategoryRecord[],
  options?: { minPrefixLength?: number },
): CategoryRecord | null {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;

  const exact = expenseCategories.find(
    (c) => c.name.trim().toLowerCase() === normalized,
  );
  if (exact) return exact;

  const minLen = options?.minPrefixLength ?? 1;
  if (normalized.length < minLen) return null;

  const prefix = expenseCategories.find((c) =>
    c.name.trim().toLowerCase().startsWith(normalized),
  );
  if (prefix) return prefix;

  const wordStart = expenseCategories.find((c) =>
    c.name
      .trim()
      .toLowerCase()
      .split(/[\s&/-]+/)
      .some((word) => word.startsWith(normalized)),
  );
  if (wordStart) return wordStart;

  return (
    expenseCategories.find((c) =>
      c.name.trim().toLowerCase().includes(normalized),
    ) ?? null
  );
}

export function filterExpenseCategories(
  query: string,
  expenseCategories: CategoryRecord[],
): CategoryRecord[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return expenseCategories;

  const scored: Array<{ category: CategoryRecord; score: number }> = [];
  for (const cat of expenseCategories) {
    const lower = cat.name.trim().toLowerCase();
    if (lower === normalized) {
      scored.push({ category: cat, score: 0 });
    } else if (lower.startsWith(normalized)) {
      scored.push({ category: cat, score: 1 });
    } else if (
      lower.split(/[\s&/-]+/).some((word) => word.startsWith(normalized))
    ) {
      scored.push({ category: cat, score: 2 });
    } else if (lower.includes(normalized)) {
      scored.push({ category: cat, score: 3 });
    }
  }

  return scored
    .sort((a, b) => a.score - b.score || a.category.name.localeCompare(b.category.name))
    .map((item) => item.category);
}

function extractHashtagCategory(
  text: string,
  expenseCategories: CategoryRecord[],
): {
  foundHashtag: boolean;
  category: CategoryRecord | null;
  unmatchedHashtag: string | null;
  rest: string;
} {
  const hashRe = /(?:^|\s)#([^\s#]+)/;
  const match = hashRe.exec(text);
  if (!match || match.index === undefined) {
    return {
      foundHashtag: false,
      category: null,
      unmatchedHashtag: null,
      rest: text,
    };
  }

  const hashOffset = match[0].indexOf("#");
  const hashStart = match.index + hashOffset;
  const afterHash = text.slice(hashStart + 1);
  const lowerAfterHash = afterHash.toLowerCase();

  // First try exact multi-word category names (longest first, e.g. "#Food & Dining")
  const byLengthDesc = [...expenseCategories].sort(
    (a, b) => b.name.trim().length - a.name.trim().length,
  );
  for (const cat of byLengthDesc) {
    const catName = cat.name.trim();
    const catLower = catName.toLowerCase();
    if (lowerAfterHash.startsWith(catLower)) {
      const nextChar = afterHash[catName.length];
      if (nextChar === undefined || /\s/.test(nextChar)) {
        return {
          foundHashtag: true,
          category: cat,
          unmatchedHashtag: null,
          rest: removeSpan(text, hashStart, hashStart + 1 + catName.length),
        };
      }
    }
  }

  // Fall back to single token right after '#'
  const token = match[1];
  const matched = matchExpenseCategory(token, expenseCategories);
  return {
    foundHashtag: true,
    category: matched,
    unmatchedHashtag: matched ? null : token,
    rest: removeSpan(text, hashStart, hashStart + 1 + token.length),
  };
}

function extractAmountToken(text: string): {
  amount: number | null;
  rest: string;
} {
  const amountRe =
    /(?:^|\s)((?:₹|rs\.?\s*)?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(k)?)(?=\s|$)/gi;

  let match: RegExpExecArray | null;
  while ((match = amountRe.exec(text)) !== null) {
    const numericRaw = match[2].replace(/,/g, "");
    const multiplier = match[3] ? 1000 : 1;
    const parsed = Number.parseFloat(numericRaw) * multiplier;
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= MAX_AMOUNT) {
      const tokenStart = match.index + (match[0].length - match[1].length);
      const tokenEnd = match.index + match[0].length;
      return {
        amount: Math.round(parsed * 100) / 100,
        rest: removeSpan(text, tokenStart, tokenEnd),
      };
    }
  }

  return { amount: null, rest: text };
}

function extractLeadingKeywordCategory(
  text: string,
  expenseCategories: CategoryRecord[],
): {
  category: CategoryRecord | null;
  rest: string;
} {
  const trimmed = normalizeWhitespace(text);
  if (!trimmed) {
    return { category: null, rest: "" };
  }

  const lower = trimmed.toLowerCase();
  const byLengthDesc = [...expenseCategories].sort(
    (a, b) => b.name.trim().length - a.name.trim().length,
  );
  for (const cat of byLengthDesc) {
    const catName = cat.name.trim();
    if (lower.startsWith(catName.toLowerCase())) {
      const nextChar = trimmed[catName.length];
      if (nextChar === undefined || /\s/.test(nextChar)) {
        return {
          category: cat,
          rest: normalizeWhitespace(trimmed.slice(catName.length)),
        };
      }
    }
  }

  const firstSpace = trimmed.search(/\s/);
  const firstWord = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const restAfterFirst =
    firstSpace === -1 ? "" : normalizeWhitespace(trimmed.slice(firstSpace + 1));

  const matched = matchExpenseCategory(firstWord, expenseCategories, {
    minPrefixLength: 3,
  });

  if (!matched) {
    return { category: null, rest: trimmed };
  }

  return {
    category: matched,
    rest: restAfterFirst,
  };
}

export function getActiveHashtagQuery(
  text: string,
  cursorPos: number,
): ActiveHashtagMatch | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const beforeCursor = text.slice(0, safeCursor);
  const match = beforeCursor.match(/(?:^|\s)#([^\s#]*)$/);
  if (!match || match.index === undefined) {
    return null;
  }

  const hashIndex = match.index + match[0].indexOf("#");
  return {
    query: match[1],
    start: hashIndex,
    end: safeCursor,
  };
}

export function buildTransactionNote(
  description: string,
  inlineNotes: string,
  extraNotes = "",
): string {
  const cleanDesc = normalizeWhitespace(description);
  const combinedNotes = normalizeWhitespace(
    [inlineNotes, extraNotes].filter(Boolean).join(" · "),
  );

  if (cleanDesc && combinedNotes) {
    return `${cleanDesc} — ${combinedNotes}`;
  }
  return cleanDesc || combinedNotes;
}

export function parseQuickExpense(
  rawInput: string,
  categories: CategoryRecord[],
  referenceDate: Date = new Date(),
): ParsedQuickExpense {
  const expenseCategories = categories.filter((c) => c.kind === "expense");
  const fallbackCategory =
    expenseCategories.find((c) => c.name.trim().toLowerCase() === "other") ??
    expenseCategories[0] ??
    null;

  const { mainText, inlineNotes } = splitInlineNotes(rawInput);

  // 1. Extract explicit #category first so multi-word names & tags don't interfere
  const hashResult = extractHashtagCategory(mainText, expenseCategories);

  // 2. Extract date (before amount so 8-digit DDMMYYYY like 19052000 is not read as amount)
  const dateResult = extractDateToken(hashResult.rest, referenceDate);

  // 3. Extract amount
  const amountResult = extractAmountToken(dateResult.rest);

  // 4. If no #hashtag was provided, try matching leading positional category keyword
  let category: CategoryRecord | null = hashResult.category;
  let categoryMatchType: ParsedQuickExpense["categoryMatchType"] = "fallback";
  let description = normalizeWhitespace(amountResult.rest);

  if (hashResult.foundHashtag) {
    if (hashResult.category) {
      categoryMatchType = "hashtag";
    } else {
      category = fallbackCategory;
      categoryMatchType = "fallback";
    }
  } else {
    const kwResult = extractLeadingKeywordCategory(
      description,
      expenseCategories,
    );
    if (kwResult.category) {
      category = kwResult.category;
      categoryMatchType = "keyword";
      description = kwResult.rest;
    } else {
      category = fallbackCategory;
      categoryMatchType = "fallback";
    }
  }

  return {
    amount: amountResult.amount,
    occurredOn: dateResult.occurredOn,
    dateLabel: formatDateLabel(dateResult.occurredOn, referenceDate),
    dateMatched: dateResult.dateMatched,
    category,
    categoryMatchType,
    unmatchedHashtag: hashResult.unmatchedHashtag,
    description,
    inlineNotes,
  };
}
