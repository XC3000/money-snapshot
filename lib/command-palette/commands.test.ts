import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type {
  AccountRecord,
  CategoryRecord,
  PersonRecord,
} from "@/lib/types/finance";
import type * as CommandsModule from "./commands";

const require = createRequire(import.meta.url);
const {
  buildCommandItems,
  buildTransactionSearchCommand,
  filterAndGroupCommands,
} = require("./commands.ts") as typeof CommandsModule;

const ACCOUNTS: AccountRecord[] = [
  {
    id: "acc-hdfc",
    name: "HDFC Savings",
    type: "bank",
    opening_balance: 50000,
    current_balance: 50000,
    archived: false,
    is_default: false,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "acc-old",
    name: "Old Wallet",
    type: "upi_wallet",
    opening_balance: 0,
    current_balance: 0,
    archived: true,
    is_default: false,
    created_at: "2026-01-01T00:00:00Z",
  },
];

const CATEGORIES: CategoryRecord[] = [
  {
    id: "cat-food",
    name: "Food & Dining",
    kind: "expense",
    icon: "utensils",
    color: "var(--chart-3)",
    is_default: true,
  },
  {
    id: "cat-salary",
    name: "Salary",
    kind: "income",
    icon: "briefcase",
    color: "var(--chart-1)",
    is_default: true,
  },
];

const PEOPLE: PersonRecord[] = [
  {
    id: "p-rahul",
    name: "Rahul",
    email: "rahul@example.com",
    archived: false,
    created_at: "2026-01-01T00:00:00Z",
    linked_user_id: null,
  },
  {
    id: "p-ex",
    name: "Old Flatmate",
    email: null,
    archived: true,
    created_at: "2026-01-01T00:00:00Z",
    linked_user_id: null,
  },
];

describe("command palette registry", () => {
  const items = buildCommandItems({
    accounts: ACCOUNTS,
    categories: CATEGORIES,
    people: PEOPLE,
  });

  it("shows Actions, Navigation, and Appearance when query is empty", () => {
    const { sections } = filterAndGroupCommands(items, "");
    assert.deepEqual(
      sections.map((s) => s.group),
      ["actions", "navigation", "theme"],
    );
  });

  it("matches navigation and quick actions across multi-token queries", () => {
    const { flat } = filterAndGroupCommands(items, "50 split");
    assert.equal(flat[0]?.id, "nav-split");

    const { flat: quick } = filterAndGroupCommands(items, "quick exp");
    assert.equal(quick[0]?.id, "action-quick-expense");
  });

  it("finds active and archived people, accounts, and categories when searched", () => {
    const { flat: personMatch } = filterAndGroupCommands(items, "rahul");
    assert.equal(personMatch[0]?.id, "person-p-rahul");
    assert.deepEqual(personMatch[0]?.action, {
      type: "navigate",
      href: "/people/p-rahul",
    });

    const { flat: archivedMatch } = filterAndGroupCommands(items, "flatmate");
    assert.equal(archivedMatch[0]?.id, "person-p-ex");

    const { flat: accountMatch } = filterAndGroupCommands(items, "hdfc");
    assert.equal(accountMatch[0]?.id, "account-acc-hdfc");
    assert.deepEqual(accountMatch[0]?.action, {
      type: "navigate",
      href: "/transactions?account=acc-hdfc",
    });

    const { flat: categoryMatch } = filterAndGroupCommands(items, "dining");
    assert.equal(categoryMatch[0]?.id, "category-cat-food");
    assert.deepEqual(categoryMatch[0]?.action, {
      type: "navigate",
      href: "/transactions?category=cat-food",
    });
  });

  it("ranks theme commands when searching dark or light", () => {
    const { flat } = filterAndGroupCommands(items, "dark");
    assert.ok(flat.some((item) => item.id === "theme-dark"));
    assert.ok(flat.some((item) => item.id === "theme-toggle"));
  });

  it("builds dynamic transaction search fallback only for non-empty queries", () => {
    assert.equal(buildTransactionSearchCommand("   "), null);
    const cmd = buildTransactionSearchCommand("nimbooz");
    assert.equal(cmd?.title, "Search transactions for “nimbooz”");
    assert.deepEqual(cmd?.action, {
      type: "search-transactions",
      query: "nimbooz",
    });
  });
});
