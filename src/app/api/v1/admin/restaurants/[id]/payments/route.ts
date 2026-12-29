import { NextResponse } from "next/server";
import { adminRecordPaymentSchema, recordManualPayment } from "@/platform/admin";
import { withPlatformGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withPlatformGuard(
  {
    bodySchema: adminRecordPaymentSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ userId, params, body, requestId }) => {
    const result = await recordManualPayment({
      actorId: userId,
      restaurantId: params.id ?? "",
      requestId,
      input: body,
    });
    return NextResponse.json(result, { status: 201 });
  },
);
