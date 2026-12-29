import { NextResponse } from "next/server";
import { findCustomerByAuthUserId } from "@/modules/customers";
import { getCustomerLoyaltySnapshot } from "@/modules/loyalty";
import { AppError } from "@/platform/errors";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["customer"],
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId }) => {
    if (!userId) throw new AppError("UNAUTHENTICATED", "Authentication required.");
    const customer = await findCustomerByAuthUserId(restaurantId, userId);
    if (!customer) {
      throw new AppError("NOT_FOUND", "Rewards profile not found.");
    }
    const snapshot = await getCustomerLoyaltySnapshot(restaurantId, customer.id);
    return NextResponse.json(
      {
        customer: {
          id: customer.id,
          name: customer.name,
          paidCount: customer.paidCount,
          redeemCode: customer.redeemCode,
        },
        ...snapshot,
      },
      { status: 200 },
    );
  },
);
