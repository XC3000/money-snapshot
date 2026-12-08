import { z } from "zod";
import { CATEGORY_ICON_MAP } from "@/lib/format/icons";

export const updateProfileNameSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(60, "Name must be 60 characters or fewer."),
});

const categoryIconSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine(
    (value) => Object.prototype.hasOwnProperty.call(CATEGORY_ICON_MAP, value),
    "Pick a valid icon.",
  );

const categoryColorSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      /^#[0-9a-fA-F]{6}$/.test(value) ||
      /^var\(--[a-z0-9-]+\)$/i.test(value) ||
      /^oklch\([^)]+\)$/i.test(value),
    "Pick a valid color.",
  );

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter a category name.")
    .max(30, "Category name must be 30 characters or fewer."),
  kind: z.enum(["expense", "income"]),
  color: categoryColorSchema,
  icon: categoryIconSchema.default("tag"),
});

export const updateCategorySchema = z.object({
  id: z.string().uuid("Invalid category."),
  name: z
    .string()
    .trim()
    .min(1, "Enter a category name.")
    .max(30, "Category name must be 30 characters or fewer."),
  kind: z.enum(["expense", "income"]).optional(),
  color: categoryColorSchema,
  icon: categoryIconSchema,
});

export type UpdateProfileNameInput = z.infer<typeof updateProfileNameSchema>;
export type CreateCategoryInput = z.input<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
