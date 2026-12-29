import { NextResponse } from "next/server";
import { normalizeIndianPhone } from "@/lib/phone";
import { customerLoginSchema } from "@/modules/customers";
import { buildCustomerUsername } from "@/platform/auth";
import { AppError } from "@/platform/errors";
import { withGuard } from "@/platform/guard";
import { loginWithUsername } from "@/platform/session";

export const POST = withGuard(
  {
    public: true,
    allowWhenSuspended: true,
    bodySchema: customerLoginSchema,
    rateLimit: { name: "auth_login_ip", points: 30, durationSeconds: 600 },
    rateLimitKeyBy: "ip",
  },
  async ({ restaurantId, body, requestId }) => {
    const normalized = normalizeIndianPhone(body.phone);
    if (!normalized) {
      throw new AppError("UNAUTHENTICATED", "Invalid phone number or credentials.");
    }

    const result = await loginWithUsername({
      username: buildCustomerUsername(restaurantId, normalized.phone10),
      secret: body.pin,
      allowedRoles: ["customer"],
      restaurantIdForAudit: restaurantId,
      requestId,
    });

    const response = NextResponse.json(
      {
        role: result.role,
        name: result.name,
        mustChangeSecret: result.mustChangeSecret,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
    for (const cookie of result.setCookies) {
      response.headers.append("Set-Cookie", cookie);
    }
    return response;
  },
);
