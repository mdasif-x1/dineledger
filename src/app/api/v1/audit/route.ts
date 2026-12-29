import { NextResponse } from "next/server";
import { auditQuerySchema } from "@/modules/reports";
import { listAuditLogs } from "@/platform/audit";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["owner"],
    querySchema: auditQuerySchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, query }) => {
    const result = await listAuditLogs(restaurantId, {
      limit: query.limit,
      beforeId: query.cursor,
    });
    return NextResponse.json(result, { status: 200 });
  },
);
