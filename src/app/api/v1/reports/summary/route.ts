import { NextResponse } from "next/server";
import { getOwnerSummaryReport, reportRangeQuerySchema } from "@/modules/reports";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["owner"],
    querySchema: reportRangeQuerySchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, query }) => {
    const report = await getOwnerSummaryReport(restaurantId, query);
    return NextResponse.json(report, { status: 200 });
  },
);
