import { z } from "zod";

const objectIdString = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid ID format");

export const billLineInputSchema = z.strictObject({
  itemId: objectIdString,
  qty: z.number().int().min(1).max(99),
});

export const createBillSchema = z.strictObject({
  items: z.array(billLineInputSchema).min(1, "Add at least one item.").max(100, "Max 100 lines per bill."),
  tableLabel: z.string().trim().max(40).optional(),
});

export const patchBillSchema = z.strictObject({
  items: z.array(billLineInputSchema).min(1).max(100),
  tableLabel: z.string().trim().max(40).nullable().optional(),
  version: z.number().int().min(1),
});

export const listBillsQuerySchema = z.strictObject({
  status: z.enum(["open", "paid", "voided"]).optional().default("open"),
  cursor: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});

export const payBillCustomerSchema = z.strictObject({
  phone: z.string().trim().min(10).max(20),
  name: z.string().trim().max(100).optional().default(""),
});

export const payBillSchema = z
  .strictObject({
    version: z.number().int().min(1),
    customer: payBillCustomerSchema.optional(),
    rewardId: objectIdString.optional(),
    redeemCode: z.string().trim().min(6).max(6).optional(),
    createLogin: z.boolean().optional().default(true),
  })
  .refine(
    (v) => {
      if (v.rewardId || v.redeemCode) {
        return Boolean(v.customer && v.rewardId && v.redeemCode);
      }
      return true;
    },
    { message: "Redeeming a reward requires customer phone, rewardId, and 6-character redeemCode." },
  );

export const attachCustomerSchema = z.strictObject({
  phone: z.string().trim().min(10).max(20),
  name: z.string().trim().max(100).optional().default(""),
  createLogin: z.boolean().optional().default(true),
});

export const voidBillSchema = z.strictObject({
  reason: z.string().trim().min(3, "Please enter a clear reason to void this bill.").max(300),
});
