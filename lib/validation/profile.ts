import { z } from "zod";
import { CATEGORY_PALETTE } from "@/lib/format/icons";

export const updateProfileNameSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(60, "Name must be 60 characters or fewer."),
});

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter a category name.")
    .max(30, "Category name must be 30 characters or fewer."),
  kind: z.enum(["expense", "income"]),
  color: z.enum(CATEGORY_PALETTE),
});

export type UpdateProfileNameInput = z.infer<typeof updateProfileNameSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
