import { createCsvExportStream, reportRangeQuerySchema } from "@/modules/reports";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

const EXPORT_LIMIT = { name: "csv_export", points: 5, durationSeconds: 3600 };

export const GET = withGuard(
  {
    roles: ["owner"],
    allowWhenSuspended: true,
    querySchema: reportRangeQuerySchema,
    rateLimit: EXPORT_LIMIT,
    rateLimitKeyBy: "user",
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, query, requestId }) => {
    const { filename, stream } = await createCsvExportStream({
      kind: "customers",
      restaurantId,
      range: query,
      actorId: userId ?? "unknown",
      requestId,
    });
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  },
);
