import { NextResponse } from "next/server";
import {
  adminCreateRestaurantSchema,
  createRestaurantWithOwner,
  listAdminRestaurants,
} from "@/platform/admin";
import { withPlatformGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withPlatformGuard(
  {
    sessionLoader: loadSessionFromRequest,
  },
  async ({ request }) => {
    const url = new URL(request.url);
    const rawFilter = url.searchParams.get("filter");
    const filter =
      rawFilter === "expiring" || rawFilter === "suspended" ? rawFilter : "all";
    const restaurants = await listAdminRestaurants({ filter });
    return NextResponse.json({ restaurants }, { status: 200 });
  },
);

export const POST = withPlatformGuard(
  {
    bodySchema: adminCreateRestaurantSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ userId, body, requestId }) => {
    const result = await createRestaurantWithOwner({
      actorId: userId,
      requestId,
      input: body,
    });
    return NextResponse.json(result, { status: 201 });
  },
);
