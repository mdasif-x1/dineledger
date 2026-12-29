import { NextResponse } from "next/server";
import { pingDb } from "@/platform/db";
import { logger } from "@/platform/logger";

export const dynamic = "force-dynamic";

// Readiness check (TRD §4 & §12): verifies MongoDB connectivity with timeout.
export async function GET(request: Request) {
  const requestId = request.headers.get("x-request-id") ?? "unknown";
  try {
    const ok = await pingDb();
    if (!ok) {
      return NextResponse.json(
        { ok: false, status: "db_unavailable", requestId },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { ok: true, status: "ready" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    logger.error({ requestId, err: err instanceof Error ? err.message : "unknown" }, "readiness check failed");
    return NextResponse.json(
      { ok: false, status: "not_ready", requestId },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
