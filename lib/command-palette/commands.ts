import type {
  AccountRecord,
  CategoryRecord,
  PersonRecord,
  TransactionKind,
} from "@/lib/types/finance";

export type CommandGroup =
  | "actions"
  | "navigation"
  | "filters"
  | "people"
  | "accounts"
  | "categories"
  | "theme";

export type CommandIconName =
  | "zap"
  | "plus"
  | "arrow-up-right"
  | "arrow-down-left"
  | "arrow-left-right"
  | "layout-grid"
  | "calendar-days"
  | "piggy-bank"
  | "wallet"
  | "users"
  | "inbox"
  | "percent"
  | "clipboard-paste"
  | "history"
  | "user-round"
  | "tag"
  | "filter"
  | "sun"
  | "moon"
  | "monitor"
  | "search";

export type CommandAction =
  | { type: "quick-expense" }
  | { type: "add-transaction"; kind: TransactionKind }
  | { type: "navigate"; href: string }
  | { type: "theme"; mode: "toggle" | "light" | "dark" | "system" }
  | { type: "search-transactions"; query: string };

export interface CommandItem {
  id: string;
  group: CommandGroup;
  title: string;
  subtitle?: string;
  keywords: string[];
  shortcut?: string;
  icon: CommandIconName;
  action: CommandAction;
  /** Optional category color token so category rows can show a subtle dot. */
  accentColor?: string;
  /** Archived items stay hidden unless the user types a matching query. */
  archived?: boolean;
}

export const COMMAND_GROUP_LABELS: Record<CommandGroup, string> = {
  actions: "Quick actions",
  navigation: "Navigation",
  filters: "Transaction filters",
  people: "People",
  accounts: "Accounts",
  categories: "Categories",
  theme: "Appearance",
};

const DEFAULT_GROUPS = new Set<CommandGroup>(["actions", "navigation", "theme"]);

const GROUP_BASE_ORDER: Record<CommandGroup, number> = {
  actions: 0,
  navigation: 1,
  filters: 2,
  people: 3,
  accounts: 4,
  categories: 5,
  theme: 6,
};

const ACCOUNT_TYPE_LABELS: Record<AccountRecord["type"], string> = {
  bank: "Bank account",
  cash: "Cash",
  card: "Credit card",
  upi_wallet: "UPI wallet",
  investment: "Investment",
};

export interface BuildCommandInput {
  accounts: AccountRecord[];
  categories: CategoryRecord[];
  people: PersonRecord[];
}

/** Build the full searchable list of global Command Palette items. */
export function buildCommandItems({
  accounts,
  categories,
  people,
}: BuildCommandInput): CommandItem[] {
  const actions: CommandItem[] = [
    {
      id: "action-quick-expense",
      group: "actions",
      title: "Quick expense",
      subtitle: "Natural-language expense capture",
      keywords: ["quick", "fast", "add", "expense", "spend", "chai", "nlp"],
      shortcut: "Q",
      icon: "zap",
      action: { type: "quick-expense" },
    },
    {
      id: "action-add-expense",
      group: "actions",
      title: "Add expense",
      subtitle: "Open full transaction form",
      keywords: ["new", "create", "expense", "spend", "bill"],
      shortcut: "N",
      icon: "arrow-up-right",
      action: { type: "add-transaction", kind: "expense" },
    },
    {
      id: "action-add-income",
      group: "actions",
      title: "Add income",
      subtitle: "Record salary, refund, or credit",
      keywords: ["new", "create", "income", "salary", "deposit", "earning"],
      icon: "arrow-down-left",
      action: { type: "add-transaction", kind: "income" },
    },
    {
      id: "action-add-transfer",
      group: "actions",
      title: "Add transfer",
      subtitle: "Move money between accounts",
      keywords: ["new", "transfer", "move", "self", "account"],
      icon: "arrow-left-right",
      action: { type: "add-transaction", kind: "transfer" },
    },
    {
      id: "action-sms-import",
      group: "actions",
      title: "Import SMS / WhatsApp / email",
      subtitle: "Parse alerts, chats and receipts",
      keywords: ["import", "sms", "whatsapp", "chat", "message", "email", "bank", "amazon", "paste", "receipt"],
      icon: "clipboard-paste",
      action: { type: "navigate", href: "/import" },
    },
  ];

  const navigation: CommandItem[] = [
    {
      id: "nav-dashboard",
      group: "navigation",
      title: "Dashboard",
      subtitle: "Monthly overview & trends",
      keywords: ["home", "overview", "summary", "charts", "net worth"],
      icon: "layout-grid",
      action: { type: "navigate", href: "/dashboard" },
    },
    {
      id: "nav-month",
      group: "navigation",
      title: "Month view",
      subtitle: "Calendar & daily spend breakdown",
      keywords: ["calendar", "monthly", "days", "month"],
      icon: "calendar-days",
      action: { type: "navigate", href: "/month" },
    },
    {
      id: "nav-transactions",
      group: "navigation",
      title: "Transactions",
      subtitle: "Ledger & filters",
      keywords: ["ledger", "history", "entries", "list", "spend"],
      icon: "arrow-left-right",
      action: { type: "navigate", href: "/transactions" },
    },
    {
      id: "nav-budgets",
      group: "navigation",
      title: "Budgets",
      subtitle: "Category spending limits",
      keywords: ["budget", "limits", "caps", "targets"],
      icon: "piggy-bank",
      action: { type: "navigate", href: "/budgets" },
    },
    {
      id: "nav-accounts",
      group: "navigation",
      title: "Accounts",
      subtitle: "Balances, banks & wallets",
      keywords: ["bank", "wallet", "cards", "cash", "balances"],
      icon: "wallet",
      action: { type: "navigate", href: "/accounts" },
    },
    {
      id: "nav-people",
      group: "navigation",
      title: "People",
      subtitle: "Shared expenses & balances owed",
      keywords: ["friends", "split", "owe", "owes", "contacts", "shares"],
      icon: "users",
      action: { type: "navigate", href: "/people" },
    },
    {
      id: "nav-shared",
      group: "navigation",
      title: "Shared with me",
      subtitle: "Expenses others tagged you on",
      keywords: ["shared", "tagged", "splits", "received"],
      icon: "inbox",
      action: { type: "navigate", href: "/shared" },
    },
    {
      id: "nav-split",
      group: "navigation",
      title: "50/30/20 Split",
      subtitle: "Needs, wants & savings allocation",
      keywords: ["50/30/20", "50", "30", "20", "rule", "allocation", "needs", "wants"],
      icon: "percent",
      action: { type: "navigate", href: "/split" },
    },
    {
      id: "nav-import",
      group: "navigation",
      title: "Message import",
      subtitle: "Import SMS, WhatsApp, emails & receipts",
      keywords: ["sms", "whatsapp", "chat", "message", "email", "paste", "alerts", "import"],
      icon: "clipboard-paste",
      action: { type: "navigate", href: "/import" },
    },
    {
      id: "nav-activity",
      group: "navigation",
      title: "Audit log",
      subtitle: "Recorded actions & failure details",
      keywords: ["audit", "activity", "log", "errors", "events"],
      icon: "history",
      action: { type: "navigate", href: "/activity" },
    },
    {
      id: "nav-profile",
      group: "navigation",
      title: "Profile",
      subtitle: "Account settings & categories",
      keywords: ["settings", "categories", "display name", "account", "preferences"],
      icon: "user-round",
      action: { type: "navigate", href: "/profile" },
    },
  ];

  const filters: CommandItem[] = [
    {
      id: "filter-all-time",
      group: "filters",
      title: "All-time transactions",
      subtitle: "Search across every month",
      keywords: ["all", "transactions", "scope", "everything", "history"],
      icon: "filter",
      action: { type: "navigate", href: "/transactions?scope=all" },
    },
    {
      id: "filter-expenses",
      group: "filters",
      title: "Filter: Expenses only",
      subtitle: "Show expense transactions",
      keywords: ["filter", "expenses", "spending", "debits"],
      icon: "arrow-up-right",
      action: { type: "navigate", href: "/transactions?type=expense" },
    },
    {
      id: "filter-income",
      group: "filters",
      title: "Filter: Income only",
      subtitle: "Show income transactions",
      keywords: ["filter", "income", "salary", "credits"],
      icon: "arrow-down-left",
      action: { type: "navigate", href: "/transactions?type=income" },
    },
    {
      id: "filter-transfers",
      group: "filters",
      title: "Filter: Transfers only",
      subtitle: "Show account transfers",
      keywords: ["filter", "transfers", "internal"],
      icon: "arrow-left-right",
      action: { type: "navigate", href: "/transactions?type=transfer" },
    },
  ];

  const sortedPeople = [...people].sort((a, b) => {
    if (a.archived !== b.archived) return a.archived ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  const peopleItems: CommandItem[] = sortedPeople.map((person) => ({
    id: `person-${person.id}`,
    group: "people",
    title: person.name,
    subtitle: person.archived
      ? person.email
        ? `${person.email} · Archived`
        : "Archived person"
      : (person.email ?? "Person ledger"),
    keywords: [
      "person",
      "friend",
      "split",
      "owe",
      person.name,
      ...(person.email ? [person.email] : []),
    ],
    icon: "users",
    archived: person.archived,
    action: { type: "navigate", href: `/people/${person.id}` },
  }));

  const accountItems: CommandItem[] = [...accounts]
    .sort((a, b) => {
      if (a.archived !== b.archived) return a.archived ? 1 : -1;
      return a.name.localeCompare(b.name);
    })
    .map((account) => ({
      id: `account-${account.id}`,
      group: "accounts",
      title: account.name,
      subtitle: account.archived
        ? `${ACCOUNT_TYPE_LABELS[account.type]} · Archived`
        : ACCOUNT_TYPE_LABELS[account.type],
      keywords: [
        "account",
        account.type,
        ACCOUNT_TYPE_LABELS[account.type],
        account.name,
      ],
      icon: "wallet",
      archived: account.archived,
      action: { type: "navigate", href: `/transactions?account=${account.id}` },
    }));

  const categoryItems: CommandItem[] = [...categories]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cat) => ({
      id: `category-${cat.id}`,
      group: "categories",
      title: cat.name,
      subtitle: cat.kind === "income" ? "Income category" : "Expense category",
      keywords: ["category", "tag", cat.kind, cat.name],
      icon: "tag",
      accentColor: cat.color,
      action: { type: "navigate", href: `/transactions?category=${cat.id}` },
    }));

  const themeItems: CommandItem[] = [
    {
      id: "theme-toggle",
      group: "theme",
      title: "Toggle dark / light mode",
      subtitle: "Switch between light and dark appearance",
      keywords: ["theme", "dark", "light", "appearance", "mode", "toggle"],
      icon: "moon",
      action: { type: "theme", mode: "toggle" },
    },
    {
      id: "theme-light",
      group: "theme",
      title: "Theme: Light",
      subtitle: "Use light appearance",
      keywords: ["theme", "light", "day", "bright", "appearance"],
      icon: "sun",
      action: { type: "theme", mode: "light" },
    },
    {
      id: "theme-dark",
      group: "theme",
      title: "Theme: Dark",
      subtitle: "Use dark appearance",
      keywords: ["theme", "dark", "night", "appearance"],
      icon: "moon",
      action: { type: "theme", mode: "dark" },
    },
    {
      id: "theme-system",
      group: "theme",
      title: "Theme: System",
      subtitle: "Follow OS appearance setting",
      keywords: ["theme", "system", "auto", "os", "appearance"],
      icon: "monitor",
      action: { type: "theme", mode: "system" },
    },
  ];

  return [
    ...actions,
    ...navigation,
    ...filters,
    ...peopleItems,
    ...accountItems,
    ...categoryItems,
    ...themeItems,
  ];
}

function scoreToken(item: CommandItem, token: string): number {
  const title = item.title.toLowerCase();
  const subtitle = (item.subtitle ?? "").toLowerCase();
  const keywords = item.keywords.map((k) => k.toLowerCase());

  if (title === token) return 100;
  if (title.startsWith(token)) return 85;
  const titleWords = title.split(/[\s/·:-]+/);
  if (titleWords.some((w) => w.startsWith(token))) return 70;
  if (title.includes(token)) return 55;
  if (keywords.some((k) => k === token)) return 45;
  if (keywords.some((k) => k.startsWith(token))) return 35;
  if (keywords.some((k) => k.includes(token))) return 25;
  if (subtitle.includes(token)) return 15;
  return 0;
}

export interface CommandSection {
  group: CommandGroup;
  label: string;
  items: CommandItem[];
}

/**
 * Filter and rank commands for `query`, grouped for display.
 * When `query` is blank, returns default Actions, Navigation, and Appearance
 * sections so the palette opens clean and scannable.
 */
export function filterAndGroupCommands(
  items: CommandItem[],
  query: string,
): { sections: CommandSection[]; flat: CommandItem[] } {
  const trimmed = query.trim().toLowerCase();

  if (!trimmed) {
    const sections: CommandSection[] = [];
    for (const group of ["actions", "navigation", "theme"] as const) {
      const groupItems = items.filter(
        (i) => i.group === group && DEFAULT_GROUPS.has(i.group) && !i.archived,
      );
      if (groupItems.length > 0) {
        sections.push({
          group,
          label: COMMAND_GROUP_LABELS[group],
          items: groupItems,
        });
      }
    }
    return {
      sections,
      flat: sections.flatMap((s) => s.items),
    };
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const scoredByGroup = new Map<
    CommandGroup,
    Array<{ item: CommandItem; score: number }>
  >();

  for (const item of items) {
    let total = 0;
    let matchedAll = true;
    for (const token of tokens) {
      const s = scoreToken(item, token);
      if (s === 0) {
        matchedAll = false;
        break;
      }
      total += s;
    }
    if (!matchedAll) continue;

    // Slightly prefer non-archived entries when scores tie.
    const adjustedScore = item.archived ? total - 5 : total;
    const list = scoredByGroup.get(item.group) ?? [];
    list.push({ item, score: adjustedScore });
    scoredByGroup.set(item.group, list);
  }

  const rankedSections = Array.from(scoredByGroup.entries())
    .map(([group, entries]) => {
      entries.sort((a, b) => b.score - a.score);
      const bestScore = entries[0]?.score ?? 0;
      return {
        group,
        label: COMMAND_GROUP_LABELS[group],
        items: entries.map((e) => e.item),
        bestScore,
      };
    })
    .sort((a, b) => {
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      return GROUP_BASE_ORDER[a.group] - GROUP_BASE_ORDER[b.group];
    });

  const sections: CommandSection[] = rankedSections.map(
    ({ group, label, items: groupItems }) => ({
      group,
      label,
      items: groupItems,
    }),
  );

  return {
    sections,
    flat: sections.flatMap((s) => s.items),
  };
}

/** Build the fallback "Search transactions for ..." command for any query. */
export function buildTransactionSearchCommand(query: string): CommandItem | null {
  const trimmed = query.trim();
  if (!trimmed) return null;
  return {
    id: "dynamic-search-transactions",
    group: "filters",
    title: `Search transactions for “${trimmed}”`,
    subtitle: "Search across all months",
    keywords: [],
    icon: "search",
    action: { type: "search-transactions", query: trimmed },
  };
}
