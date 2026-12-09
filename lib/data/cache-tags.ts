export const userTags = {
  shell: (userId: string) => `shell-${userId}`,
  profile: (userId: string) => `profile-${userId}`,
  accounts: (userId: string) => `accounts-${userId}`,
  categories: (userId: string) => `categories-${userId}`,
  transactions: (userId: string) => `tx-${userId}`,
  budgets: (userId: string) => `budgets-${userId}`,
  activity: (userId: string) => `activity-${userId}`,
} as const;
