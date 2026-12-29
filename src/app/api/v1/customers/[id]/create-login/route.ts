import { NextResponse } from "next/server";
import { createCustomerLogin } from "@/modules/customers";
import { withGuard } from "@/platform/guard";
import { requireIdempotencyKey } from "@/platform/idempotency";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["staff", "owner"],
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, tenant, userId, role, params, requestId, request }) => {
    const idempotencyKey = requireIdempotencyKey(request);
    const host = request.headers.get("host") ?? tenant.domains[0] ?? "localhost";
    const scheme = process.env.APP_ENV === "local" ? "http" : "https";

    const result = await createCustomerLogin({
      restaurantId,
      customerId: params.id ?? "",
      restaurantName: tenant.name,
      actorId: userId!,
      actorRole: role!,
      requestId,
      idempotencyKey,
      loginUrl: `${scheme}://${host}/rewards/login`,
    });

    return NextResponse.json(result, { status: 200 });
  },
);
