import { z } from "zod";

export const transactionKindValues = ["income", "expense", "transfer"] as const;

export const saveTransactionSchema = z
  .object({
    id: z.string().uuid().optional(),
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
  })
  .superRefine((data, ctx) => {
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
