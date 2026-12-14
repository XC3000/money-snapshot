import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type { AccountRecord, CategoryRecord } from "@/lib/types/finance";
import type * as QuickExpenseModule from "./quick-expense";

const require = createRequire(import.meta.url);
const {
  filterExpenseCategories,
  getActiveTrigger,
  parseQuickExpense,
  toCategoryName,
} = require("./quick-expense.ts") as typeof QuickExpenseModule;

function cat(id: string, name: string, kind: "expense" | "income" = "expense"): CategoryRecord {
  return { id, name, kind, icon: "tag", color: "ink-2", is_default: true };
}

const CATEGORIES: CategoryRecord[] = [
  cat("cat-food", "Food & Dining"),
  cat("cat-groceries", "Groceries"),
  cat("cat-transport", "Transport"),
  cat("cat-bills", "Bills & Utilities"),
  cat("cat-other", "Other"),
  cat("cat-salary", "Salary", "income"),
];

function acct(
  id: string,
  name: string,
  archived = false,
  isDefault = false,
): AccountRecord {
  return {
    id,
    name,
    type: "bank",
    opening_balance: 0,
    current_balance: 0,
    archived,
    is_default: isDefault,
    created_at: "2026-01-01T00:00:00Z",
  };
}

const ACCOUNTS: AccountRecord[] = [
  acct("acc-hdfc", "HDFC Bank"),
  acct("acc-cash", "Cash"),
  acct("acc-old", "Old Card", true),
];

// Reference: Wednesday 9 Dec 2026.
const REF = new Date(2026, 11, 9, 12, 0, 0);

function parse(input: string, extra: Partial<QuickExpenseModule.QuickParseOptions> = {}) {
  return parseQuickExpense(input, {
    categories: CATEGORIES,
    accounts: ACCOUNTS,
    referenceDate: REF,
    ...extra,
  });
}

function tokenText(input: string, parsed: QuickExpenseModule.ParsedQuickExpense) {
  return parsed.tokens.map((t) => `${t.type}:${input.slice(t.start, t.end)}`);
}

describe("parseQuickExpense", () => {
  it("parses amount, natural date, #category, title and // description", () => {
    const input = "450 25 August #food Swiggy dinner // split with Ana";
    const parsed = parse(input);

    assert.equal(parsed.amount, 450);
    assert.equal(parsed.occurredOn, "2026-08-25");
    assert.equal(parsed.dateMatched, true);
    assert.equal(parsed.category?.id, "cat-food");
    assert.equal(parsed.categoryMatchType, "hashtag");
    assert.equal(parsed.title, "Swiggy dinner");
    assert.equal(parsed.description, "split with Ana");
    assert.deepEqual(tokenText(input, parsed), [
      "amount:450",
      "date:25 August",
      "category:#food",
      "separator://",
    ]);
  });

  it("rolls year-less future dates to last year", () => {
    const parsed = parse("300 25 dec coffee");
    assert.equal(parsed.occurredOn, "2025-12-25");
    assert.equal(parsed.date?.rolledBack, true);
    assert.equal(parsed.title, "coffee");
  });

  it("supports 12th / ordinals, and date before amount", () => {
    const parsed = parse("12th december 1,250.50 electricity #bills & utilities");
    assert.equal(parsed.occurredOn, "2025-12-12");
    assert.equal(parsed.amount, 1250.5);
    assert.equal(parsed.category?.id, "cat-bills");
    assert.equal(parsed.title, "electricity");

    const ordinal = parse("120 12th #transport");
    assert.equal(ordinal.occurredOn, "2026-11-12");
    assert.equal(ordinal.amount, 120);
  });

  it("keeps 'tomorrow' as plain title text and defaults to today", () => {
    const parsed = parse("500 tomorrow party");
    assert.equal(parsed.dateMatched, false);
    assert.equal(parsed.occurredOn, "2026-12-09");
    assert.equal(parsed.dateLabel, "Today");
    assert.equal(parsed.title, "tomorrow party");
  });

  it("flags explicit future dates", () => {
    const parsed = parse("500 25 dec 2026 gift");
    assert.equal(parsed.date?.isFuture, true);
    assert.equal(parsed.amount, 500);
  });

  it("reads a trailing 4-digit number as the amount when nothing else is", () => {
    const parsed = parse("25 aug 2000 rent");
    assert.equal(parsed.amount, 2000);
    assert.equal(parsed.occurredOn, "2026-08-25");
    assert.equal(parsed.title, "rent");
  });

  it("understands currency and shorthand amounts", () => {
    assert.equal(parse("₹ 99 tea").amount, 99);
    assert.equal(parse("rs450 lunch").amount, 450);
    assert.equal(parse("rs. 450 lunch").amount, 450);
    assert.equal(parse("450/- lunch").amount, 450);
    assert.equal(parse("1.5k shoes").amount, 1500);
    assert.equal(parse("2L car").amount, 200000);
    assert.equal(parse("5 km auto").amount, 5);
  });

  it("matches @account mentions including multi-word names; skips archived", () => {
    const multi = parse("80 @hdfc bank auto");
    assert.equal(multi.account?.id, "acc-hdfc");
    assert.equal(multi.accountMatchType, "mention");
    assert.equal(multi.title, "auto");

    const short = parse("80 @cash auto");
    assert.equal(short.account?.id, "acc-cash");

    const archived = parse("80 @old auto");
    assert.equal(archived.account?.id, "acc-hdfc");
    assert.equal(archived.accountMatchType, "default");
    assert.equal(archived.unmatchedMention, "old");
  });

  it("uses the remembered default account when no mention", () => {
    assert.equal(parse("80 auto", { defaultAccountId: "acc-cash" }).account?.id, "acc-cash");
    assert.equal(parse("80 auto", { defaultAccountId: "missing" }).account?.id, "acc-hdfc");
  });

  it("prefers the configured default account over remembered lastAccountId when no mention", () => {
    const withDefault: AccountRecord[] = [
      acct("acc-hdfc", "HDFC Bank"),
      acct("acc-cash", "Cash", false, true),
      acct("acc-upi", "UPI Wallet"),
    ];
    assert.equal(
      parse("80 auto", { accounts: withDefault, defaultAccountId: "acc-upi" }).account?.id,
      "acc-cash",
    );
    assert.equal(
      parse("80 @upi auto", { accounts: withDefault, defaultAccountId: "acc-hdfc" }).account?.id,
      "acc-upi",
    );
  });

  it("reports unmatched hashtags so the UI can offer to create them", () => {
    const parsed = parse("300 #coffee Latte");
    assert.equal(parsed.unmatchedHashtag, "coffee");
    assert.equal(parsed.category?.id, "cat-other");
    assert.equal(parsed.categoryMatchType, "fallback");
    assert.equal(parsed.title, "Latte");
    assert.equal(toCategoryName("coffee-beans"), "Coffee beans");
  });

  it("prefers learned hints over keyword guesses, and keeps the word in the title", () => {
    const parsed = parse("450 swiggy dinner", { hints: { swiggy: "cat-food" } });
    assert.equal(parsed.category?.id, "cat-food");
    assert.equal(parsed.categoryMatchType, "learned");
    assert.equal(parsed.categoryMatchedBy, "swiggy");
    assert.equal(parsed.title, "swiggy dinner");

    const stale = parse("450 swiggy dinner", { hints: { swiggy: "deleted-cat" } });
    assert.equal(stale.categoryMatchType, "fallback");
  });

  it("infers category from keywords without stripping them from the title", () => {
    const first = parse("1200 yesterday groceries weekly veggies");
    assert.equal(first.occurredOn, "2026-12-08");
    assert.equal(first.category?.id, "cat-groceries");
    assert.equal(first.categoryMatchType, "keyword");
    assert.equal(first.title, "groceries weekly veggies");

    const later = parse("150 uber to office transport");
    assert.equal(later.category?.id, "cat-transport");

    // Substrings and income categories never match.
    assert.equal(parse("40 tea").categoryMatchType, "fallback");
    assert.equal(parse("300 salary bonus").category?.id, "cat-other");
  });

  it("supports the | separator and an empty title", () => {
    const parsed = parse("90 #food | office snacks");
    assert.equal(parsed.title, "");
    assert.equal(parsed.description, "office snacks");
  });

  it("strips leading WhatsApp message header and ignores time colons", () => {
    const input = "[11/12, 00:41] Richard: 330 Myntra";
    const parsed = parse(input, { referenceDate: new Date(2026, 11, 13, 21, 30, 0) });
    assert.equal(parsed.amount, 330);
    assert.equal(parsed.occurredOn, "2026-12-11");
    assert.equal(parsed.dateMatched, true);
    assert.equal(parsed.title, "Myntra");
    assert.deepEqual(tokenText(input, parsed), [
      "date:[11/12, 00:41]",
      "amount:330",
    ]);

    // Time like 11:19 is never misparsed as an amount.
    const timeOnly = parse("dinner at 11:19 pm");
    assert.equal(timeOnly.amount, null);
  });
});

describe("getActiveTrigger & filtering", () => {
  it("detects # and @ at the caret", () => {
    const input = "450 today #fo";
    assert.deepEqual(getActiveTrigger(input, input.length), {
      trigger: "#",
      query: "fo",
      start: 10,
      end: 13,
    });
    const at = "450 @hd";
    assert.equal(getActiveTrigger(at, at.length)?.trigger, "@");
    assert.equal(getActiveTrigger("450 lunch", 9), null);
  });

  it("ranks categories by prefix", () => {
    const matches = filterExpenseCategories(
      "fo",
      CATEGORIES.filter((c) => c.kind === "expense"),
    );
    assert.equal(matches[0]?.id, "cat-food");
  });
});
