import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type { CategoryRecord } from "@/lib/types/finance";
import type * as QuickExpenseModule from "./quick-expense";

const require = createRequire(import.meta.url);
const {
  buildTransactionNote,
  filterExpenseCategories,
  getActiveHashtagQuery,
  parseQuickExpense,
} = require("./quick-expense.ts") as typeof QuickExpenseModule;

const CATEGORIES: CategoryRecord[] = [
  {
    id: "cat-food",
    name: "Food & Dining",
    kind: "expense",
    icon: "utensils",
    color: "ink-2",
    is_default: true,
  },
  {
    id: "cat-groceries",
    name: "Groceries",
    kind: "expense",
    icon: "shopping-basket",
    color: "ink-2",
    is_default: true,
  },
  {
    id: "cat-transport",
    name: "Transport",
    kind: "expense",
    icon: "car",
    color: "ink-2",
    is_default: true,
  },
  {
    id: "cat-bills",
    name: "Bills & Utilities",
    kind: "expense",
    icon: "receipt",
    color: "ink-2",
    is_default: true,
  },
  {
    id: "cat-other",
    name: "Other",
    kind: "expense",
    icon: "tag",
    color: "ink-2",
    is_default: true,
  },
  {
    id: "cat-salary",
    name: "Salary",
    kind: "income",
    icon: "briefcase",
    color: "ink-2",
    is_default: true,
  },
];

// Reference local date: 2026-12-08
const REF = new Date(2026, 11, 8, 12, 0, 0);

describe("parseQuickExpense", () => {
  it("parses amount, today, #hashtag category, and description", () => {
    const parsed = parseQuickExpense(
      "450 today #Food Swiggy dinner",
      CATEGORIES,
      REF,
    );

    assert.equal(parsed.amount, 450);
    assert.equal(parsed.occurredOn, "2026-12-08");
    assert.equal(parsed.dateLabel, "Today");
    assert.equal(parsed.dateMatched, true);
    assert.equal(parsed.category?.id, "cat-food");
    assert.equal(parsed.categoryMatchType, "hashtag");
    assert.equal(parsed.description, "Swiggy dinner");
    assert.equal(parsed.inlineNotes, "");
  });

  it("parses yesterday, positional category keyword, and inline // notes", () => {
    const parsed = parseQuickExpense(
      "1200 yesterday groceries Weekly veggies // bigbasket",
      CATEGORIES,
      REF,
    );

    assert.equal(parsed.amount, 1200);
    assert.equal(parsed.occurredOn, "2026-12-07");
    assert.equal(parsed.dateLabel, "Yesterday");
    assert.equal(parsed.category?.id, "cat-groceries");
    assert.equal(parsed.categoryMatchType, "keyword");
    assert.equal(parsed.description, "Weekly veggies");
    assert.equal(parsed.inlineNotes, "bigbasket");
    assert.equal(
      buildTransactionNote(parsed.description, parsed.inlineNotes),
      "Weekly veggies — bigbasket",
    );
  });

  it("disambiguates 'date 19052000' DDMMYYYY from amount", () => {
    const parsed = parseQuickExpense(
      "500 date 19052000 #Transport Metro card",
      CATEGORIES,
      REF,
    );

    assert.equal(parsed.amount, 500);
    assert.equal(parsed.occurredOn, "2000-05-19");
    assert.equal(parsed.dateMatched, true);
    assert.equal(parsed.category?.id, "cat-transport");
    assert.equal(parsed.description, "Metro card");
  });

  it("supports bare 8-digit DDMMYYYY date, tomorrow, currency symbol, commas, and multi-word #category", () => {
    const parsed = parseQuickExpense(
      "₹1,250.50 tomorrow #Bills & Utilities Electricity bill",
      CATEGORIES,
      REF,
    );

    assert.equal(parsed.amount, 1250.5);
    assert.equal(parsed.occurredOn, "2026-12-09");
    assert.equal(parsed.dateLabel, "Tomorrow");
    assert.equal(parsed.category?.id, "cat-bills");
    assert.equal(parsed.description, "Electricity bill");

    const bareCompact = parseQuickExpense("250 19052000 Coffee", CATEGORIES, REF);
    assert.equal(bareCompact.amount, 250);
    assert.equal(bareCompact.occurredOn, "2000-05-19");
    assert.equal(bareCompact.description, "Coffee");
  });

  it("falls back to Other when category is unknown or omitted and never picks income categories", () => {
    const unmatchedHash = parseQuickExpense(
      "300 #Coffee Latte",
      CATEGORIES,
      REF,
    );
    assert.equal(unmatchedHash.category?.id, "cat-other");
    assert.equal(unmatchedHash.categoryMatchType, "fallback");
    assert.equal(unmatchedHash.unmatchedHashtag, "Coffee");
    assert.equal(unmatchedHash.description, "Latte");

    const noCategory = parseQuickExpense("300 salary bonus", CATEGORIES, REF);
    assert.equal(noCategory.category?.id, "cat-other");
    assert.equal(noCategory.categoryMatchType, "fallback");
    assert.equal(noCategory.description, "salary bonus");
  });

  it("ignores invalid calendar dates such as 31022026", () => {
    const parsed = parseQuickExpense(
      "400 date 31022026 snacks",
      CATEGORIES,
      REF,
    );
    assert.equal(parsed.amount, 400);
    assert.equal(parsed.occurredOn, "2026-12-08");
    assert.equal(parsed.dateMatched, false);
  });

  it("detects active #hashtag queries and filters expense categories", () => {
    const input = "450 today #fo";
    const active = getActiveHashtagQuery(input, input.length);
    assert.deepEqual(active, { query: "fo", start: 10, end: 13 });

    const matches = filterExpenseCategories("fo", CATEGORIES.filter((c) => c.kind === "expense"));
    assert.equal(matches[0]?.id, "cat-food");
  });
});
