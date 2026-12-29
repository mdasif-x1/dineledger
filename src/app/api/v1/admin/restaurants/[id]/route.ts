import { NextResponse } from "next/server";
import { ensureLoyaltyResumeHookRegistered } from "@/modules/loyalty";
import { adminPatchRestaurantSchema, updateAdminRestaurant } from "@/platform/admin";
import { withPlatformGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

ensureLoyaltyResumeHookRegistered();

export const PATCH = withPlatformGuard(
  {
    bodySchema: adminPatchRestaurantSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ userId, params, body, requestId }) => {
    const result = await updateAdminRestaurant({
      actorId: userId,
      restaurantId: params.id ?? "",
      requestId,
      input: body,
    });
    return NextResponse.json(result, { status: 200 });
  },
);
