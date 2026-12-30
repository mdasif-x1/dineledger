import { NextResponse } from "next/server";
import { patchOrderSchema, updateOrderByStaff } from "@/modules/ordering";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const PATCH = withGuard(
  {
    roles: ["staff", "owner"],
    bodySchema: patchOrderSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, role, params, body, requestId }) => {
    const result = await updateOrderByStaff({
      restaurantId,
      orderId: params.id ?? "",
      action: body.action,
      prepMinutes: body.prepMinutes,
      actorId: userId!,
      actorRole: role!,
      requestId,
    });
    return NextResponse.json(result, { status: 200 });
  },
);
