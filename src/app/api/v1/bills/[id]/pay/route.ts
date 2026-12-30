import { NextResponse } from "next/server";
import { payBill, payBillSchema } from "@/modules/billing";
import { ensureOrderingBillPaidHookRegistered } from "@/modules/ordering";
import { AppError } from "@/platform/errors";
import { withGuard } from "@/platform/guard";
import { requireIdempotencyKey } from "@/platform/idempotency";
import { loadSessionFromRequest } from "@/platform/session";

ensureOrderingBillPaidHookRegistered();

export const POST = withGuard(
  {
    roles: ["staff", "owner"],
    bodySchema: payBillSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, tenant, userId, role, body, params, requestId, request }) => {
    const billId = params.id;
    if (!billId) throw new AppError("VALIDATION", "Bill ID is required.");
    const idempotencyKey = requireIdempotencyKey(request);
    const origin = request.headers.get("origin") ?? `https://${tenant.domains[0] ?? "localhost"}`;
    const result = await payBill({
      restaurantId,
      restaurantName: tenant.name,
      loginUrl: `${origin}/rewards/login`,
      billId,
      version: body.version,
      customer: body.customer,
      rewardId: body.rewardId,
      redeemCode: body.redeemCode,
      createLogin: body.createLogin,
      actorId: userId ?? "unknown",
      actorRole: role ?? "staff",
      requestId,
      idempotencyKey,
    });
    return NextResponse.json(result, { status: 200 });
  },
);
