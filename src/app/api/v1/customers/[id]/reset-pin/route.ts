import { NextResponse } from "next/server";
import { resetCustomerPin } from "@/modules/customers";
import { withGuard } from "@/platform/guard";
import { requireIdempotencyKey } from "@/platform/idempotency";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["owner"],
    sessionLoader: loadSessionFromRequest,
    rateLimit: { name: "pin_reset", points: 5, durationSeconds: 3600 },
    rateLimitKeyBy: "user",
  },
  async ({ restaurantId, tenant, userId, params, requestId, request }) => {
    const idempotencyKey = requireIdempotencyKey(request);
    const host = request.headers.get("host") ?? tenant.domains[0] ?? "localhost";
    const scheme = process.env.APP_ENV === "local" ? "http" : "https";

    const result = await resetCustomerPin({
      restaurantId,
      customerId: params.id ?? "",
      restaurantName: tenant.name,
      actorId: userId!,
      requestId,
      idempotencyKey,
      loginUrl: `${scheme}://${host}/rewards/login`,
    });

    return NextResponse.json(result, { status: 200 });
  },
);
