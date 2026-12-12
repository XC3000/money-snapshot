import { z } from "zod";

export const savePersonSchema = z.object({
  id: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Enter a name.")
    .max(60, "Name must be 60 characters or fewer."),
  email: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .toLowerCase()
        .max(254, "Email is too long.")
        .email("Enter a valid email."),
    ])
    .optional(),
});

export type SavePersonInput = z.input<typeof savePersonSchema>;

export const transactionShareInputSchema = z.object({
  personId: z.string().uuid("Invalid person."),
  shareAmount: z.coerce
    .number()
    .finite("Enter a valid share.")
    .min(0, "Share can't be negative.")
    .max(1_000_000_000, "Share is too large."),
});

export type TransactionShareInput = z.infer<typeof transactionShareInputSchema>;
