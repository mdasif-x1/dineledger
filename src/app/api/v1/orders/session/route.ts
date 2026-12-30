import { NextResponse } from "next/server";
import {
  getActiveTableSessionFromSecret,
  TABLE_SESSION_COOKIE,
} from "@/modules/ordering";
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
    const session = await getActiveTableSessionFromSecret(restaurantId, secret);
    return NextResponse.json({ session }, { status: 200 });
  },
);
