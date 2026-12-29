import { NextResponse } from "next/server";
import { customerChangePinSchema } from "@/modules/customers";
import { withGuard } from "@/platform/guard";
import { changeOwnSecret, loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["customer"],
    allowWhenMustChangeSecret: true,
    allowWhenSuspended: true,
    bodySchema: customerChangePinSchema,
    sessionLoader: loadSessionFromRequest,
    rateLimit: { name: "auth_change_secret", points: 10, durationSeconds: 600 },
    rateLimitKeyBy: "user",
  },
  async ({ userId, restaurantId, body, requestId }) => {
    await changeOwnSecret({
      userId: userId!,
      restaurantId,
      role: "customer",
      currentSecret: body.currentPin,
      newSecret: body.newPin,
      requestId,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  },
);
