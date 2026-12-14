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

export const returnAllocationInputSchema = z.object({
  personId: z.string().uuid("Invalid person."),
  amount: z.coerce
    .number()
    .finite("Enter a valid allocation.")
    .positive("Allocation must be greater than zero.")
    .max(1_000_000_000, "Amount is too large."),
});

const returnFieldsShape = {
  accountId: z.string().uuid("Choose an account for the refund."),
  amount: z.coerce
    .number()
    .finite("Enter a valid return amount.")
    .positive("Return amount must be greater than zero.")
    .max(1_000_000_000, "That amount looks too large."),
  occurredAt: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), "Pick a valid date & time."),
  note: z
    .string()
    .trim()
    .max(200, "Note must be 200 characters or fewer.")
    .optional(),
  allocations: z.array(returnAllocationInputSchema).max(20).optional(),
};

function refineReturnAllocations(
  data: {
    amount: number;
    allocations?: { personId: string; amount: number }[];
  },
  ctx: z.RefinementCtx,
) {
  const allocs = data.allocations ?? [];
  const ids = new Set(allocs.map((a) => a.personId));
  if (ids.size !== allocs.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["allocations"],
      message: "Each person can only appear once in return allocations.",
    });
  }
  const allocTotal = allocs.reduce((sum, a) => sum + a.amount, 0);
  if (Math.round(allocTotal * 100) > Math.round(data.amount * 100)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["allocations"],
      message: "Allocated return amounts exceed the return total.",
    });
  }
}

export const recordReturnSchema = z
  .object({
    transactionId: z.string().uuid("Invalid transaction."),
    ...returnFieldsShape,
  })
  .superRefine(refineReturnAllocations);

export type RecordReturnInput = z.input<typeof recordReturnSchema>;

export const updateReturnSchema = z
  .object({
    returnId: z.string().uuid("Invalid return."),
    ...returnFieldsShape,
  })
  .superRefine(refineReturnAllocations);

export type UpdateReturnInput = z.input<typeof updateReturnSchema>;

export const recordSettlementSchema = z.object({
  transactionId: z.string().uuid("Invalid transaction."),
  personId: z.string().uuid("Invalid person."),
  amount: z.coerce
    .number()
    .finite("Enter a valid settlement amount.")
    .positive("Settlement amount must be greater than zero.")
    .max(1_000_000_000, "That amount looks too large."),
  settledAt: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), "Pick a valid date & time."),
  note: z
    .string()
    .trim()
    .max(200, "Note must be 200 characters or fewer.")
    .optional(),
});

export type RecordSettlementInput = z.input<typeof recordSettlementSchema>;
