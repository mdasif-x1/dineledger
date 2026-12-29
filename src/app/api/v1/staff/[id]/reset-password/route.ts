import { NextResponse } from "next/server";
import { withGuard } from "@/platform/guard";
import { requireIdempotencyKey } from "@/platform/idempotency";
import { loadSessionFromRequest } from "@/platform/session";
import { resetStaffPassword } from "@/platform/staff";

export const POST = withGuard(
  {
    roles: ["owner"],
    sessionLoader: loadSessionFromRequest,
    rateLimit: { name: "staff_password_reset", points: 5, durationSeconds: 3600 },
    rateLimitKeyBy: "user",
  },
  async ({ restaurantId, userId, params, requestId, request }) => {
    const idempotencyKey = requireIdempotencyKey(request);
    const result = await resetStaffPassword({
      restaurantId,
      staffUserId: params.id ?? "",
      actorId: userId!,
      requestId,
      idempotencyKey,
    });
    return NextResponse.json(result, { status: 200 });
  },
);
