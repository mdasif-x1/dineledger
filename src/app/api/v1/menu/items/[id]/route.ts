import { NextResponse } from "next/server";
import { editMenuItem, patchMenuItemSchema } from "@/modules/menu";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const PATCH = withGuard(
  {
    roles: ["owner"],
    bodySchema: patchMenuItemSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, params, body, requestId }) => {
    const item = await editMenuItem({
      restaurantId,
      itemId: params.id ?? "",
      actorId: userId!,
      requestId,
      updates: body,
    });
    return NextResponse.json({ item }, { status: 200 });
  },
);
