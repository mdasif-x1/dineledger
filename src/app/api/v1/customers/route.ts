import { NextResponse } from "next/server";
import { getOwnerCustomersList, ownerCustomersQuerySchema } from "@/modules/reports";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["owner"],
    querySchema: ownerCustomersQuerySchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, query }) => {
    const result = await getOwnerCustomersList(restaurantId, query);
    return NextResponse.json(result, { status: 200 });
  },
);
