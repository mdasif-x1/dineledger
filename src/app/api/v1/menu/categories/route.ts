import { NextResponse } from "next/server";
import { addMenuCategory, createCategorySchema, listCategories } from "@/modules/menu";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["owner"],
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId }) => {
    const categories = await listCategories(restaurantId, { includeArchived: true });
    return NextResponse.json({ categories }, { status: 200 });
  },
);

export const POST = withGuard(
  {
    roles: ["owner"],
    bodySchema: createCategorySchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, body, requestId }) => {
    const category = await addMenuCategory({
      restaurantId,
      actorId: userId!,
      requestId,
      name: body.name,
      sort: body.sort,
    });
    return NextResponse.json({ category }, { status: 201 });
  },
);
