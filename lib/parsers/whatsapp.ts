import { buildValidISODate, formatLocalISODate } from "./natural-date.ts";

export interface WhatsAppMessage {
  sender: string;
  body: string;
  occurredOn: string;
  occurredAt: string | null;
  /** True when the header date resolved to the future (explicit year). */
  isFuture: boolean;
}

export interface LeadingWhatsAppHeader {
  sender: string;
  occurredOn: string;
  occurredAt: string | null;
  isFuture: boolean;
  /** End index of the full `[date, time] Sender: ` prefix in raw input. */
  headerEnd: number;
  /** Span of the date/time portion (for syntax highlighting as a date token). */
  dateTokenStart: number;
  dateTokenEnd: number;
}

const BIDI_PREFIX_RE = /^[\s\u200e\u200f\u202a-\u202e\u2066-\u2069]*/;
const BRACKET_HEADER_RE =
  /^([\s\u200e\u200f\u202a-\u202e\u2066-\u2069]*\[(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?,\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u202f\u00a0]*(?:am|pm))?)\])\s+([^:\n]{1,80}?):(?:[ \t]+|$)(.*)$/i;
const DASH_HEADER_RE =
  /^([\s\u200e\u200f\u202a-\u202e\u2066-\u2069]*(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?,\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u202f\u00a0]*(?:am|pm))?))\s+-\s+([^:\n]{1,80}?):(?:[ \t]+|$)(.*)$/i;

const SYSTEM_MESSAGE_RE =
  /^(?:<Media omitted>|(?:image|video|audio|sticker|document|gif|contact card)\s+omitted|this message was deleted|you deleted this message|messages and calls are end-to-end encrypted\.|missed (?:voice|video) call|waiting for this message\.)$/i;

const EDITED_SUFFIX_RE = /\s*<This message was edited>\s*$/i;

function stripInvisible(text: string): string {
  return text
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\u202f\u00a0]/g, " ");
}

function resolveHeaderDate(
  firstNum: number,
  secondNum: number,
  rawYear: string | undefined,
  referenceDate: Date,
): { iso: string; isFuture: boolean } | null {
  const todayIso = formatLocalISODate(referenceDate);

  // Default to DD/MM (en-IN); fall back to MM/DD only when month > 12.
  let day = firstNum;
  let month = secondNum;
  if (month > 12 && day >= 1 && day <= 12) {
    day = secondNum;
    month = firstNum;
  }

  if (rawYear) {
    const year = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear);
    const iso = buildValidISODate(year, month, day);
    return iso ? { iso, isFuture: iso > todayIso } : null;
  }

  const refYear = referenceDate.getFullYear();
  for (let offset = 0; offset <= 8; offset++) {
    const iso = buildValidISODate(refYear - offset, month, day);
    if (iso && iso <= todayIso) {
      return { iso, isFuture: false };
    }
  }
  return null;
}

function parseHeaderTime(raw: string): string | null {
  const clean = stripInvisible(raw).trim();
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(clean);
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

function matchHeaderLine(
  line: string,
  referenceDate: Date,
): {
  sender: string;
  occurredOn: string;
  occurredAt: string | null;
  isFuture: boolean;
  rest: string;
  headerEnd: number;
  dateTokenStart: number;
  dateTokenEnd: number;
} | null {
  const match = BRACKET_HEADER_RE.exec(line) ?? DASH_HEADER_RE.exec(line);
  if (!match) return null;

  const first = Number.parseInt(match[2], 10);
  const second = Number.parseInt(match[3], 10);
  const resolved = resolveHeaderDate(first, second, match[4], referenceDate);
  if (!resolved) return null;

  const occurredAt = parseHeaderTime(match[5]);
  const sender = stripInvisible(match[6]).trim();
  if (!sender) return null;

  const rest = match[7] ?? "";
  const leadingPad = BIDI_PREFIX_RE.exec(match[1])?.[0].length ?? 0;

  return {
    sender,
    occurredOn: resolved.iso,
    occurredAt,
    isFuture: resolved.isFuture,
    rest,
    headerEnd: line.length - rest.length,
    dateTokenStart: leadingPad,
    dateTokenEnd: match[1].length,
  };
}

function cleanMessageBody(raw: string): string {
  return stripInvisible(raw).replace(EDITED_SUFFIX_RE, "").trim();
}

/**
 * Splits a copied or exported WhatsApp chat transcript into structured messages.
 * Returns an empty array if no WhatsApp message headers are present.
 */
export function parseWhatsAppMessages(
  rawInput: string,
  referenceDate: Date = new Date(),
): WhatsAppMessage[] {
  const lines = rawInput.split(/\r?\n/);
  const blocks: {
    sender: string;
    occurredOn: string;
    occurredAt: string | null;
    isFuture: boolean;
    bodyLines: string[];
  }[] = [];

  for (const line of lines) {
    const header = matchHeaderLine(line, referenceDate);
    if (header) {
      blocks.push({
        sender: header.sender,
        occurredOn: header.occurredOn,
        occurredAt: header.occurredAt,
        isFuture: header.isFuture,
        bodyLines: header.rest ? [header.rest] : [],
      });
    } else if (blocks.length > 0) {
      blocks[blocks.length - 1].bodyLines.push(line);
    }
  }

  if (blocks.length === 0) return [];

  const messages: WhatsAppMessage[] = [];
  for (const block of blocks) {
    const body = cleanMessageBody(block.bodyLines.join("\n"));
    if (!body || SYSTEM_MESSAGE_RE.test(body)) continue;
    messages.push({
      sender: block.sender,
      body,
      occurredOn: block.occurredOn,
      occurredAt: block.occurredAt,
      isFuture: block.isFuture,
    });
  }
  return messages;
}

/**
 * Extracts a leading WhatsApp header from a single pasted message so Quick Expense
 * can strip `[date, time] Sender: ` while preserving raw-input token offsets.
 */
export function extractLeadingWhatsAppHeader(
  rawInput: string,
  referenceDate: Date = new Date(),
): LeadingWhatsAppHeader | null {
  const newlineIdx = rawInput.search(/\r?\n/);
  const firstLine = newlineIdx === -1 ? rawInput : rawInput.slice(0, newlineIdx);
  const header = matchHeaderLine(firstLine, referenceDate);
  if (!header) return null;

  return {
    sender: header.sender,
    occurredOn: header.occurredOn,
    occurredAt: header.occurredAt,
    isFuture: header.isFuture,
    headerEnd: header.headerEnd,
    dateTokenStart: header.dateTokenStart,
    dateTokenEnd: header.dateTokenEnd,
  };
}
