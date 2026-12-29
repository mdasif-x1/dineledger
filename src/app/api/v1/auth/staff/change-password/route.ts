import { NextResponse } from "next/server";
import { staffChangePasswordSchema } from "@/modules/customers";
import { withGuard } from "@/platform/guard";
import { changeOwnSecret, loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["staff", "owner"],
    allowWhenMustChangeSecret: true,
    allowWhenSuspended: true,
    bodySchema: staffChangePasswordSchema,
    sessionLoader: loadSessionFromRequest,
    rateLimit: { name: "auth_change_secret", points: 10, durationSeconds: 600 },
    rateLimitKeyBy: "user",
  },
  async ({ userId, restaurantId, role, body, requestId }) => {
    await changeOwnSecret({
      userId: userId!,
      restaurantId,
      role: role!,
      currentSecret: body.currentPassword,
      newSecret: body.newPassword,
      requestId,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  },
);
