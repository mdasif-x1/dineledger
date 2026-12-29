import { NextResponse } from "next/server";
import {
  createBill,
  createBillSchema,
  listBillsPaginated,
  listBillsQuerySchema,
} from "@/modules/billing";
import { withGuard } from "@/platform/guard";
import { requireIdempotencyKey } from "@/platform/idempotency";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["staff", "owner"],
    querySchema: listBillsQuerySchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, query }) => {
    const result = await listBillsPaginated(restaurantId, {
      status: query.status,
      cursor: query.cursor,
      limit: query.limit,
    });
    return NextResponse.json(result, { status: 200 });
  },
);

export const POST = withGuard(
  {
    roles: ["staff", "owner"],
    bodySchema: createBillSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, role, body, requestId, request }) => {
    const idempotencyKey = requireIdempotencyKey(request);
    const bill = await createBill({
      restaurantId,
      items: body.items,
      tableLabel: body.tableLabel,
      actorId: userId ?? "unknown",
      actorRole: role ?? "staff",
      requestId,
      idempotencyKey,
    });
    return NextResponse.json({ bill }, { status: 201 });
  },
);
