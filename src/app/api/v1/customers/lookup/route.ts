import { NextResponse } from "next/server";
import { lookupCustomerForCounter, lookupCustomerSchema } from "@/modules/customers";
import { getCustomerLoyaltySnapshot } from "@/modules/loyalty";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["staff", "owner"],
    bodySchema: lookupCustomerSchema,
    sessionLoader: loadSessionFromRequest,
    rateLimit: { name: "customer_lookup", points: 60, durationSeconds: 600 },
    rateLimitKeyBy: "user",
  },
  async ({ restaurantId, body }) => {
    const customer = await lookupCustomerForCounter(restaurantId, body.phone);
    if (!customer) {
      return NextResponse.json({ customer: null }, { status: 200 });
    }
    const loyalty = await getCustomerLoyaltySnapshot(restaurantId, customer.id);
    // PRD §4.7: staff sees name, hasLogin, locked, progress, usable rewards ONLY (never redeemCode).
    return NextResponse.json(
      {
        customer: {
          ...customer,
          campaignActive: loyalty.campaignActive,
          progress: loyalty.progress,
          usableRewards: loyalty.usableRewards,
        },
      },
      { status: 200 },
    );
  },
);
