import { NextResponse } from "next/server";
import { getTodayReport } from "@/modules/reports";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["staff", "owner"],
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId }) => {
    const report = await getTodayReport(restaurantId);
    return NextResponse.json(report, { status: 200 });
  },
);
