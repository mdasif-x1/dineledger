import { NextResponse } from "next/server";
import { editMenuCategory, patchCategorySchema } from "@/modules/menu";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const PATCH = withGuard(
  {
    roles: ["owner"],
    bodySchema: patchCategorySchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, params, body, requestId }) => {
    const category = await editMenuCategory({
      restaurantId,
      categoryId: params.id ?? "",
      actorId: userId!,
      requestId,
      updates: body,
    });
    return NextResponse.json({ category }, { status: 200 });
  },
);
