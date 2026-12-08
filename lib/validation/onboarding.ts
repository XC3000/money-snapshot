import { z } from "zod";

export const accountTypeValues = [
  "bank",
  "cash",
  "card",
  "upi_wallet",
  "investment",
] as const;

export const onboardingSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Enter your name")
    .max(60, "Name must be 60 characters or fewer"),
  accounts: z
    .array(
      z.object({
        name: z
          .string()
          .trim()
          .min(1, "Enter an account name")
          .max(40, "Account name is too long"),
        type: z.enum(accountTypeValues),
        openingBalance: z.coerce
          .number()
          .finite("Enter a valid balance")
          .min(-1000000000, "Balance is out of range")
          .max(1000000000, "Balance is out of range"),
      }),
    )
    .max(5, "You can add up to 5 accounts here"),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;
