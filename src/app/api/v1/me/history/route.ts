import { NextResponse } from "next/server";
import { z } from "zod";
import { listPaidBillsForCustomer } from "@/modules/billing";
import { findCustomerByAuthUserId } from "@/modules/customers";
import { AppError } from "@/platform/errors";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

const querySchema = z.strictObject({
  cursor: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});

export const GET = withGuard(
  {
    roles: ["customer"],
    querySchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, query }) => {
    if (!userId) throw new AppError("UNAUTHENTICATED", "Authentication required.");
    const customer = await findCustomerByAuthUserId(restaurantId, userId);
    if (!customer) {
      throw new AppError("NOT_FOUND", "Rewards profile not found.");
    }
    const history = await listPaidBillsForCustomer(restaurantId, customer.id, {
      cursor: query.cursor,
      limit: query.limit,
    });
    return NextResponse.json(history, { status: 200 });
  },
);
