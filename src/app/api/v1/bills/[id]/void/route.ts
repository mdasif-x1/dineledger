import { NextResponse } from "next/server";
import { voidBill, voidBillSchema } from "@/modules/billing";
import { AppError } from "@/platform/errors";
import { withGuard } from "@/platform/guard";
import { requireIdempotencyKey } from "@/platform/idempotency";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["owner"],
    bodySchema: voidBillSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, body, params, requestId, request }) => {
    const billId = params.id;
    if (!billId) throw new AppError("VALIDATION", "Bill ID is required.");
    const idempotencyKey = requireIdempotencyKey(request);
    const result = await voidBill({
      restaurantId,
      billId,
      reason: body.reason,
      actorId: userId ?? "unknown",
      requestId,
      idempotencyKey,
    });
    return NextResponse.json(result, { status: 200 });
  },
);
