import { NextResponse } from "next/server";
import { listMySessionOrders, TABLE_SESSION_COOKIE } from "@/modules/ordering";
import { withGuard } from "@/platform/guard";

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
  { public: true },
  async ({ restaurantId, request }) => {
    const secret = readCookie(request, TABLE_SESSION_COOKIE);
    const data = await listMySessionOrders({
      restaurantId,
      sessionSecret: secret,
    });
    return NextResponse.json(data, { status: 200 });
  },
);
