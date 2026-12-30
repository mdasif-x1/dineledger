import { z } from "zod";

const objectIdString = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid ID format");

export const createTableSchema = z.strictObject({
  label: z.string().trim().min(1, "Enter a table label (e.g. T1 or Patio 2).").max(40),
});

export const patchTableSchema = z
  .strictObject({
    label: z.string().trim().min(1).max(40).optional(),
    active: z.boolean().optional(),
    rotateQr: z.boolean().optional(),
  })
  .refine(
    (v) => v.label !== undefined || v.active !== undefined || v.rotateQr === true,
    { message: "Specify label, active, or rotateQr." },
  );

export const orderLineInputSchema = z.strictObject({
  itemId: objectIdString,
  qty: z.number().int().min(1).max(99),
});

export const createOrderSchema = z.strictObject({
  items: z.array(orderLineInputSchema).min(1, "Add at least one dish.").max(100, "Max 100 lines per order."),
  customerPhone: z.string().trim().max(20).optional().default(""),
  note: z.string().trim().max(200).optional().default(""),
});

export const listOrdersQuerySchema = z.strictObject({
  since: z.string().trim().max(40).optional(),
  status: z.enum(["active", "all", "new", "accepted", "served", "paid", "cancelled"]).optional().default("active"),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export const patchOrderSchema = z.strictObject({
  action: z.enum(["accept", "served", "cancel", "prep"]).optional(),
  prepMinutes: z.number().int().min(1).max(180).optional(),
});
