import { NextResponse } from "next/server";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";
import { createStaffAccount, createStaffSchema, listRestaurantStaff } from "@/platform/staff";

export const GET = withGuard(
  {
    roles: ["owner"],
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId }) => {
    const staff = await listRestaurantStaff(restaurantId);
    return NextResponse.json({ staff }, { status: 200 });
  },
);

export const POST = withGuard(
  {
    roles: ["owner"],
    bodySchema: createStaffSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, body, requestId }) => {
    const result = await createStaffAccount({
      restaurantId,
      actorId: userId!,
      requestId,
      input: body,
    });
    return NextResponse.json(result, { status: 201 });
  },
);
