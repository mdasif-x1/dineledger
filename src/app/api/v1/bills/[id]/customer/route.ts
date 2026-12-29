import { NextResponse } from "next/server";
import { attachCustomerSchema, attachCustomerToPaidBill } from "@/modules/billing";
import { AppError } from "@/platform/errors";
import { withGuard } from "@/platform/guard";
import { requireIdempotencyKey } from "@/platform/idempotency";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["staff", "owner"],
    bodySchema: attachCustomerSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, tenant, userId, role, body, params, requestId, request }) => {
    const billId = params.id;
    if (!billId) throw new AppError("VALIDATION", "Bill ID is required.");
    const idempotencyKey = requireIdempotencyKey(request);
    const origin = request.headers.get("origin") ?? `https://${tenant.domains[0] ?? "localhost"}`;
    const result = await attachCustomerToPaidBill({
      restaurantId,
      restaurantName: tenant.name,
      loginUrl: `${origin}/rewards/login`,
      billId,
      phone: body.phone,
      name: body.name,
      createLogin: body.createLogin,
      actorId: userId ?? "unknown",
      actorRole: role ?? "staff",
      requestId,
      idempotencyKey,
    });
    return NextResponse.json(result, { status: 200 });
  },
);
