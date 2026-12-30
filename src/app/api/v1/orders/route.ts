import { NextResponse } from "next/server";
import {
  createOrderSchema,
  createQrOrder,
  listOrdersQuerySchema,
  listStaffOrdersQueue,
  TABLE_SESSION_COOKIE,
} from "@/modules/ordering";
import { withGuard } from "@/platform/guard";
import { requireIdempotencyKey } from "@/platform/idempotency";
import { loadSessionFromRequest } from "@/platform/session";

function readCookie(request: Request, name: string): string | null {
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export const GET = withGuard(
  {
    roles: ["staff", "owner"],
    querySchema: listOrdersQuerySchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, query }) => {
    const orders = await listStaffOrdersQueue({
      restaurantId,
      status: query.status,
      since: query.since,
      limit: query.limit,
    });
    return NextResponse.json({ orders }, { status: 200 });
  },
);

export const POST = withGuard(
  {
    public: true,
    bodySchema: createOrderSchema,
  },
  async ({ restaurantId, body, request, requestId }) => {
    const idempotencyKey = requireIdempotencyKey(request);
    const secret = readCookie(request, TABLE_SESSION_COOKIE);
    const { order, replayed } = await createQrOrder({
      restaurantId,
      sessionSecret: secret,
      items: body.items,
      customerPhone: body.customerPhone,
      note: body.note,
      idempotencyKey,
      requestId,
    });
    return NextResponse.json({ order }, { status: replayed ? 200 : 201 });
  },
);
