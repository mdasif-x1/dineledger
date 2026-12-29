import { NextResponse } from "next/server";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest, logoutCurrentSession } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["customer", "staff", "owner"],
    allowWhenMustChangeSecret: true,
    allowWhenSuspended: true,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ request }) => {
    const clearCookies = await logoutCurrentSession(request);
    const response = NextResponse.json({ ok: true }, { status: 200 });
    for (const cookie of clearCookies) {
      response.headers.append("Set-Cookie", cookie);
    }
    return response;
  },
);
