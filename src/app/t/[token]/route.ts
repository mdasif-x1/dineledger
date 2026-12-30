import { NextResponse } from "next/server";
import { getEnv } from "@/platform/env";
import { requireTenantByHost } from "@/platform/tenant";
import { startTableSessionFromQr, TABLE_SESSION_COOKIE } from "@/modules/ordering";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const rawHost = request.headers.get("host");
  if (!rawHost) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Restaurant not found.", requestId: "qr" } },
      { status: 404 },
    );
  }

  let tenant;
  try {
    tenant = await requireTenantByHost(rawHost);
  } catch {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Restaurant not found.", requestId: "qr" } },
      { status: 404 },
    );
  }

  const reqUrl = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto") ?? reqUrl.protocol.replace(/:$/, "");
  const origin = `${proto}://${rawHost}`;

  if (tenant.status === "suspended") {
    return NextResponse.redirect(`${origin}/menu?tableStatus=suspended`, { status: 302 });
  }

  try {
    const started = await startTableSessionFromQr({
      restaurantId: tenant.id,
      token: token ?? "",
      userAgent: request.headers.get("user-agent") ?? "",
    });
    const res = NextResponse.redirect(
      `${origin}/menu?table=${encodeURIComponent(started.tableLabel)}`,
      { status: 302 },
    );
    const isProd = getEnv().APP_ENV === "production";
    res.cookies.set(TABLE_SESSION_COOKIE, started.secret, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/",
      maxAge: 7200, // 2 hours (PRD §5)
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Table QR code is invalid or inactive.", requestId: "qr" } },
      { status: 404 },
    );
  }
}
