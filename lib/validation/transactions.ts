import { z } from "zod";
import { transactionShareInputSchema } from "@/lib/validation/people";

export const transactionKindValues = ["income", "expense", "transfer"] as const;

export const saveTransactionSchema = z
  .object({
    id: z.string().uuid().optional(),
    clientRequestId: z.string().uuid().optional(),
    kind: z.enum(transactionKindValues),
    amount: z.coerce
      .number()
      .finite("Enter a valid amount.")
      .positive("Enter an amount greater than zero.")
      .max(1_000_000_000, "That amount looks too large."),
    occurredOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date."),
    accountId: z.string().uuid("Choose an account."),
    transferAccountId: z.string().uuid().nullable().optional(),
    categoryId: z.string().uuid().nullable().optional(),
    customCategoryName: z
      .string()
      .trim()
      .max(30, "Category name must be 30 characters or fewer.")
      .optional(),
    title: z
      .string()
      .trim()
      .max(120, "Title must be 120 characters or fewer.")
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, "Description must be 500 characters or fewer.")
      .optional(),
    shares: z
      .array(transactionShareInputSchema)
      .max(20, "Tag up to 20 people.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const shares = data.shares ?? [];
    if (shares.length > 0) {
      if (data.kind !== "expense") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["shares"],
          message: "People can only be tagged on expenses.",
        });
      }
      const ids = new Set(shares.map((s) => s.personId));
      if (ids.size !== shares.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["shares"],
          message: "Each person can only be tagged once.",
        });
      }
      const total = shares.reduce((sum, s) => sum + s.shareAmount, 0);
      if (Math.round(total * 100) > Math.round(data.amount * 100)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["shares"],
          message: "Shares add up to more than the expense amount.",
        });
      }
    }
    if (data.kind === "transfer") {
      if (!data.transferAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["transferAccountId"],
          message: "Choose a destination account.",
        });
      } else if (data.transferAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["transferAccountId"],
          message: "Choose two different accounts for a transfer.",
        });
      }
    } else {
      const hasCustom = Boolean(data.customCategoryName?.trim());
      if (!data.categoryId && !hasCustom) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["categoryId"],
          message: "Pick a category or type a new one.",
        });
      }
    }
  });

export type SaveTransactionInput = z.infer<typeof saveTransactionSchema>;

export const updateTransactionCategorySchema = z
  .object({
    transactionId: z.string().uuid("Invalid transaction."),
    categoryId: z.string().uuid().nullable().optional(),
    customCategoryName: z
      .string()
      .trim()
      .max(30, "Category name must be 30 characters or fewer.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const hasCustom = Boolean(data.customCategoryName?.trim());
    if (!data.categoryId && !hasCustom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["categoryId"],
        message: "Pick a category or enter a new one.",
      });
    }
  });

export type UpdateTransactionCategoryInput = z.infer<
  typeof updateTransactionCategorySchema
>;
