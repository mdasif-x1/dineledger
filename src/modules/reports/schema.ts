import { z } from "zod";
import { addDaysToBusinessDate, getBusinessDate } from "@/lib/time";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function countInclusiveDays(from: string, to: string): number {
  const [fy = 0, fm = 1, fd = 1] = from.split("-").map(Number);
  const [ty = 0, tm = 1, td = 1] = to.split("-").map(Number);
  const diffMs = Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd);
  return Math.floor(diffMs / 86_400_000) + 1;
}

export const reportRangeQuerySchema = z
  .strictObject({
    from: z.string().regex(DATE_RE, "Use YYYY-MM-DD format").optional(),
    to: z.string().regex(DATE_RE, "Use YYYY-MM-DD format").optional(),
  })
  .transform((v) => {
    const today = getBusinessDate();
    return {
      from: v.from ?? addDaysToBusinessDate(today, -29),
      to: v.to ?? today,
    };
  })
  .refine((v) => v.from <= v.to, { message: "Start date must be on or before end date." })
  .refine((v) => countInclusiveDays(v.from, v.to) <= 366, {
    message: "Date range cannot exceed 366 days.",
  });

export const ownerCustomersQuerySchema = z.strictObject({
  search: z.string().trim().max(80).optional(),
  inactiveDays: z.coerce.number().int().min(1).max(365).optional(),
  cursor: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});

export const auditQuerySchema = z.strictObject({
  cursor: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});
