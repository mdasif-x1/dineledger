import { z } from "zod";

export const dietSchema = z.enum(["veg", "non-veg", "egg"]);
export type DietType = z.infer<typeof dietSchema>;

export const imageSchema = z.strictObject({
  publicId: z.string().trim().min(5).max(240),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  bytes: z.number().int().min(1),
  alt: z.string().trim().min(1).max(140),
});

export const createCategorySchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  sort: z.number().int().min(0).max(10_000).optional(),
});

export const patchCategorySchema = z.strictObject({
  name: z.string().trim().min(1).max(60).optional(),
  sort: z.number().int().min(0).max(10_000).optional(),
  archived: z.boolean().optional(),
});

export const createMenuItemSchema = z.strictObject({
  categoryId: z.string().trim().min(24).max(24),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(240).optional().default(""),
  pricePaise: z.number().int().min(1).max(10_000_000),
  diet: dietSchema,
  featured: z.boolean().optional().default(false),
  available: z.boolean().optional().default(true),
  image: imageSchema.nullable().optional().default(null),
  sort: z.number().int().min(0).max(10_000).optional().default(0),
});

export const patchMenuItemSchema = z.strictObject({
  categoryId: z.string().trim().min(24).max(24).optional(),
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(240).optional(),
  pricePaise: z.number().int().min(1).max(10_000_000).optional(),
  diet: dietSchema.optional(),
  featured: z.boolean().optional(),
  available: z.boolean().optional(),
  archived: z.boolean().optional(),
  image: imageSchema.nullable().optional(),
  sort: z.number().int().min(0).max(10_000).optional(),
});

export const bulkRowSchema = z.strictObject({
  category: z.string().trim().max(60),
  item: z.string().trim().max(100),
  price: z.string().trim().max(32),
  diet: z.string().trim().max(20).optional().default(""),
  description: z.string().trim().max(240).optional().default(""),
});

export const bulkMenuRequestSchema = z.strictObject({
  rows: z.array(bulkRowSchema).min(1).max(200),
  dryRun: z.boolean().default(true),
});

export const listItemsQuerySchema = z.strictObject({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
  categoryId: z.string().optional(),
  includeArchived: z.enum(["true", "false"]).optional(),
});
