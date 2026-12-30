import { NextResponse } from "next/server";
import { patchTableSchema, updateRestaurantTable } from "@/modules/ordering";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const PATCH = withGuard(
  {
    roles: ["owner"],
    bodySchema: patchTableSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, params, body, requestId }) => {
    const result = await updateRestaurantTable({
      restaurantId,
      tableId: params.id ?? "",
      label: body.label,
      active: body.active,
      rotateQr: body.rotateQr,
      actorId: userId!,
      requestId,
    });
    return NextResponse.json(result, { status: 200 });
  },
);
