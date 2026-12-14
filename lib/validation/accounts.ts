import { z } from "zod";
import { accountTypeValues } from "@/lib/validation/onboarding";

export const saveAccountSchema = z.object({
  id: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(2, "Give the account a name (at least 2 characters).")
    .max(40, "Account name must be 40 characters or fewer."),
  type: z.enum(accountTypeValues),
  openingBalance: z.coerce
    .number()
    .finite("Opening balance must be a valid number.")
    .min(-1_000_000_000, "Balance is out of range.")
    .max(1_000_000_000, "Balance is out of range."),
  isDefault: z.boolean().optional(),
});

export type SaveAccountInput = z.infer<typeof saveAccountSchema>;
