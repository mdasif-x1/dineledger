import { NextResponse } from "next/server";
import { bulkMenuRequestSchema, processBulkMenu } from "@/modules/menu";
import { withGuard } from "@/platform/guard";
import { requireIdempotencyKey } from "@/platform/idempotency";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["owner"],
    bodySchema: bulkMenuRequestSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, body, requestId, request }) => {
    const idempotencyKey = body.dryRun ? undefined : requireIdempotencyKey(request);
    const result = await processBulkMenu({
      restaurantId,
      actorId: userId!,
      requestId,
      rows: body.rows,
      dryRun: body.dryRun,
      idempotencyKey,
    });
    return NextResponse.json(result, { status: body.dryRun ? 200 : 201 });
  },
);
