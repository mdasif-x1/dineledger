import { NextResponse } from "next/server";
import { adminLoginSchema, loginPlatformAdmin } from "@/platform/admin";
import { withPlatformGuard } from "@/platform/guard";

export const POST = withPlatformGuard(
  {
    public: true,
    bodySchema: adminLoginSchema,
    rateLimit: { name: "admin_login_ip", points: 30, durationSeconds: 600 },
  },
  async ({ body, requestId }) => {
    const result = await loginPlatformAdmin({ input: body, requestId });
    const response = NextResponse.json(
      { role: result.role, name: result.name },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
    for (const cookie of result.setCookies) {
      response.headers.append("Set-Cookie", cookie);
    }
    return response;
  },
);
