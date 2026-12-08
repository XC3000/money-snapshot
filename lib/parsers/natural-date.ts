/**
 * Natural-language date parsing for quick entry.
 *
 * Rules:
 * - Dates without a year resolve to the most recent past occurrence
 *   ("25 Dec" typed on 9 Dec 2026 → 25 Dec 2025).
 * - Bare ordinals ("12th") resolve to the most recent past month containing that day.
 * - Weekdays resolve to the most recent past occurrence.
 * - Future-pointing keywords ("tomorrow") are intentionally not recognised.
 * - Explicit dates (with a year) that land in the future are matched but flagged
 *   via `isFuture` so the caller can block saving.
 */

export interface DateMatch {
  iso: string;
  start: number;
  end: number;
  /** The year was not typed and had to be inferred. */
  inferredYear: boolean;
  /** Inference moved the date back (previous year / previous month) to avoid the future. */
  rolledBack: boolean;
  /** The resolved date is after the reference date (only possible for explicit years). */
  isFuture: boolean;
  /** A bare 4-digit number was consumed as the year (it could also be an amount). */
  bareYear: boolean;
}

export interface NaturalDateOptions {
  /** Allow an unmarked 4-digit number after a day/month to be read as the year. Default true. */
  allowBareYear?: boolean;
}

export function formatLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDaysLocal(base: Date, days: number): Date {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function buildValidISODate(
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

export function isoToLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "Today", "Yesterday", "Mon, 25 Aug" (current year) or "Mon, 25 Aug 2025". */
export function describeDate(iso: string, referenceDate: Date): string {
  const todayIso = formatLocalISODate(referenceDate);
  if (iso === todayIso) return "Today";
  if (iso === formatLocalISODate(addDaysLocal(referenceDate, -1))) {
    return "Yesterday";
  }
  if (iso === formatLocalISODate(addDaysLocal(referenceDate, 1))) {
    return "Tomorrow";
  }
  const date = isoToLocalDate(iso);
  const sameYear = date.getFullYear() === referenceDate.getFullYear();
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

const MONTH_SRC =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

function monthIndex(token: string): number {
  const key = token.toLowerCase().slice(0, 3);
  return [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ].indexOf(key);
}

const WEEKDAY_FULL_SRC =
  "monday|tuesday|wednesday|thursday|friday|saturday|sunday";
// Short forms collide with ordinary words ("sun", "sat", "wed"), so they
// only count when preceded by "last" / "on".
const WEEKDAY_SHORT_SRC = "mon|tues?|wed|thu(?:rs?)?|fri|sat|sun";

function weekdayIndex(token: string): number {
  const key = token.toLowerCase().slice(0, 3);
  return ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(key);
}

// Token boundaries: not glued to letters/digits or to #/@ tags.
const START = String.raw`(?<![\p{L}\p{N}#@/.\-₹])`;
const END = String.raw`(?![\p{L}\p{N}]|[\/.\-]\p{N})`;
const PREFIX = String.raw`(?:(?:on|date|dated)\s+)?`;
const ORD = String.raw`(?:st|nd|rd|th)?`;

// ---------------------------------------------------------------------------
// Resolution helpers
// ---------------------------------------------------------------------------

interface Resolved {
  iso: string;
  inferredYear: boolean;
  rolledBack: boolean;
}

/** Resolve day/month with no year to the most recent non-future occurrence. */
function resolveYearless(
  day: number,
  month: number,
  ref: Date,
): Resolved | null {
  const todayIso = formatLocalISODate(ref);
  const refYear = ref.getFullYear();
  // Walk back up to 8 years (handles Feb 29).
  for (let offset = 0; offset <= 8; offset++) {
    const iso = buildValidISODate(refYear - offset, month, day);
    if (iso && iso <= todayIso) {
      return { iso, inferredYear: true, rolledBack: offset > 0 };
    }
  }
  return null;
}

function resolveExplicit(
  day: number,
  month: number,
  year: number,
): Resolved | null {
  const iso = buildValidISODate(year, month, day);
  return iso ? { iso, inferredYear: false, rolledBack: false } : null;
}

function resolveBareOrdinal(day: number, ref: Date): Resolved | null {
  const todayIso = formatLocalISODate(ref);
  for (let offset = 0; offset <= 12; offset++) {
    const d = new Date(ref.getFullYear(), ref.getMonth() - offset, 1);
    const iso = buildValidISODate(d.getFullYear(), d.getMonth() + 1, day);
    if (iso && iso <= todayIso) {
      return { iso, inferredYear: true, rolledBack: offset > 0 };
    }
  }
  return null;
}

function parseYearToken(raw: string | undefined): number | null {
  if (!raw) return null;
  const clean = raw.replace(/^'/, "");
  if (clean.length === 2) return 2000 + Number(clean);
  return Number(clean);
}

function relative(ref: Date, days: number): Resolved {
  return {
    iso: formatLocalISODate(addDaysLocal(ref, days)),
    inferredYear: false,
    rolledBack: false,
  };
}

// ---------------------------------------------------------------------------
// Pattern table (priority order)
// ---------------------------------------------------------------------------

interface Pattern {
  re: RegExp;
  /** Day/month-name pattern whose trailing year may be an amount. */
  named?: boolean;
  resolve: (
    m: RegExpExecArray,
    ref: Date,
    opts: Required<NaturalDateOptions>,
  ) => (Resolved & { bareYear?: boolean }) | null;
}

function rx(body: string): RegExp {
  return new RegExp(`${START}${PREFIX}(?:${body})${END}`, "giu");
}

const PATTERNS: Pattern[] = [
  // day before yesterday
  {
    re: rx(String.raw`day\s+before\s+yesterday`),
    resolve: (_m, ref) => relative(ref, -2),
  },
  // today / yesterday
  {
    re: rx(String.raw`(today|tod|yesterday|yest|yday|ytd)`),
    resolve: (m, ref) =>
      relative(ref, m[1].toLowerCase().startsWith("to") ? 0 : -1),
  },
  // N days/weeks ago
  {
    re: rx(
      String.raw`(\d{1,3}|a|an|one|two|three)\s*(d|days?|w|wks?|weeks?)\s+ago`,
    ),
    resolve: (m, ref) => {
      const words: Record<string, number> = {
        a: 1,
        an: 1,
        one: 1,
        two: 2,
        three: 3,
      };
      const n = words[m[1].toLowerCase()] ?? Number(m[1]);
      const perUnit = m[2].toLowerCase().startsWith("w") ? 7 : 1;
      if (!Number.isFinite(n) || n * perUnit > 3650) return null;
      return relative(ref, -n * perUnit);
    },
  },
  // last week
  {
    re: rx(String.raw`last\s+week`),
    resolve: (_m, ref) => relative(ref, -7),
  },
  // ISO yyyy-mm-dd
  {
    re: rx(String.raw`(\d{4})-(\d{1,2})-(\d{1,2})`),
    resolve: (m) => resolveExplicit(Number(m[3]), Number(m[2]), Number(m[1])),
  },
  // 25 August / 25th Aug / 25-aug / 1st of March [2025 | '25 | , 2025]
  {
    re: rx(
      String.raw`(\d{1,2})${ORD}(?:\s+of)?[\s\-]*(${MONTH_SRC})\.?(?:(?:,\s*|[\s\-]+)('\d{2}|\d{4}))?`,
    ),
    named: true,
    resolve: (m, ref, opts) =>
      resolveNamed(Number(m[1]), monthIndex(m[2]) + 1, m[3], ref, opts),
  },
  // Aug 25 / August 25th [, 2025]
  {
    re: rx(
      String.raw`(${MONTH_SRC})\.?[\s\-]*(\d{1,2})${ORD}(?:(?:,\s*|\s+)('\d{2}|\d{4}))?`,
    ),
    named: true,
    resolve: (m, ref, opts) =>
      resolveNamed(Number(m[2]), monthIndex(m[1]) + 1, m[3], ref, opts),
  },
  // 25/08/2025, 25-08-25, 25/08
  {
    re: rx(String.raw`(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{4}|\d{2}))?`),
    resolve: (m, ref) => {
      const day = Number(m[1]);
      const month = Number(m[2]);
      const year = parseYearToken(m[3]);
      return year === null
        ? resolveYearless(day, month, ref)
        : resolveExplicit(day, month, year);
    },
  },
  // Compact DDMMYYYY
  {
    re: rx(String.raw`(\d{2})(\d{2})(\d{4})`),
    resolve: (m) => resolveExplicit(Number(m[1]), Number(m[2]), Number(m[3])),
  },
  // Weekdays: full names, or short names after last/on
  {
    re: new RegExp(
      `${START}(?:(?:(last|on)\\s+)(${WEEKDAY_FULL_SRC}|${WEEKDAY_SHORT_SRC})|(${WEEKDAY_FULL_SRC}))${END}`,
      "giu",
    ),
    resolve: (m, ref) => {
      const qualifier = m[1]?.toLowerCase();
      const target = weekdayIndex(m[2] ?? m[3]);
      if (target < 0) return null;
      let diff = (ref.getDay() - target + 7) % 7;
      if (diff === 0 && qualifier === "last") diff = 7;
      return relative(ref, -diff);
    },
  },
  // Bare ordinal: 12th, the 3rd
  {
    re: rx(String.raw`(?:the\s+)?(\d{1,2})(st|nd|rd|th)`),
    resolve: (m, ref) => resolveBareOrdinal(Number(m[1]), ref),
  },
];

function resolveNamed(
  day: number,
  month: number,
  yearToken: string | undefined,
  ref: Date,
  opts: Required<NaturalDateOptions>,
): (Resolved & { bareYear?: boolean }) | null {
  if (month < 1) return null;
  const isBare = Boolean(yearToken && /^\d{4}$/.test(yearToken));
  if (yearToken && (!isBare || opts.allowBareYear)) {
    const resolved = resolveExplicit(day, month, parseYearToken(yearToken)!);
    return resolved ? { ...resolved, bareYear: isBare } : null;
  }
  return resolveYearless(day, month, ref);
}

/**
 * Finds the first recognisable date expression in `text`.
 * Spans are reported in `text` coordinates (the token includes "on"/"date" prefixes).
 */
export function parseNaturalDate(
  text: string,
  referenceDate: Date = new Date(),
  options: NaturalDateOptions = {},
): DateMatch | null {
  const opts: Required<NaturalDateOptions> = {
    allowBareYear: options.allowBareYear ?? true,
  };
  const todayIso = formatLocalISODate(referenceDate);

  for (const pattern of PATTERNS) {
    pattern.re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.re.exec(text)) !== null) {
      const resolved = pattern.resolve(match, referenceDate, opts);
      if (!resolved) continue;

      let matchedText = match[0];
      // A bare 4-digit year rejected by allowBareYear=false was still consumed
      // by the regex; trim the span back to the day/month part.
      if (pattern.named && !opts.allowBareYear) {
        matchedText = matchedText.replace(/(?:,\s*|[\s\-]+)\d{4}$/, "");
      }

      return {
        iso: resolved.iso,
        start: match.index,
        end: match.index + matchedText.length,
        inferredYear: resolved.inferredYear,
        rolledBack: resolved.rolledBack,
        isFuture: resolved.iso > todayIso,
        bareYear: Boolean(resolved.bareYear),
      };
    }
  }

  return null;
}
