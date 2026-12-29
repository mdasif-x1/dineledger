import { NextResponse } from "next/server";
import {
  addMenuItem,
  createMenuItemSchema,
  listItemsQuerySchema,
  listMenuItemsPaginated,
} from "@/modules/menu";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["staff", "owner"],
    querySchema: listItemsQuerySchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, query, role }) => {
    const result = await listMenuItemsPaginated(restaurantId, {
      cursor: query.cursor,
      limit: query.limit,
      categoryId: query.categoryId,
      includeArchived: role === "owner" && query.includeArchived === "true",
    });
    return NextResponse.json(result, { status: 200 });
  },
);

export const POST = withGuard(
  {
    roles: ["owner"],
    bodySchema: createMenuItemSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, body, requestId }) => {
    const item = await addMenuItem({
      restaurantId,
      actorId: userId!,
      requestId,
      input: body,
    });
    return NextResponse.json({ item }, { status: 201 });
  },
);
