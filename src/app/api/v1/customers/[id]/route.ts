import { NextResponse } from "next/server";
import { getOwnerCustomerProfile } from "@/modules/reports";
import { AppError } from "@/platform/errors";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["owner"],
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, params }) => {
    const customerId = params.id;
    if (!customerId) throw new AppError("VALIDATION", "Customer ID is required.");
    const profile = await getOwnerCustomerProfile(restaurantId, customerId);
    return NextResponse.json(profile, { status: 200 });
  },
);
