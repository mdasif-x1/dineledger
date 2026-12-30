import { NextResponse } from "next/server";
import {
  createRestaurantTable,
  createTableSchema,
  getRestaurantTables,
} from "@/modules/ordering";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["staff", "owner"],
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId }) => {
    const tables = await getRestaurantTables(restaurantId);
    return NextResponse.json({ tables }, { status: 200 });
  },
);

export const POST = withGuard(
  {
    roles: ["owner"],
    bodySchema: createTableSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, body, requestId }) => {
    const created = await createRestaurantTable({
      restaurantId,
      label: body.label,
      actorId: userId!,
      requestId,
    });
    return NextResponse.json(created, { status: 201 });
  },
);
