import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Process liveness check (TRD §4 & §12): intentionally skips tenant guard and DB.
export function GET() {
  return NextResponse.json(
    { ok: true, status: "healthy" },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
