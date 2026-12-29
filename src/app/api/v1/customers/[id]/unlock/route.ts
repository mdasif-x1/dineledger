import { NextResponse } from "next/server";
import { unlockCustomerAccount } from "@/modules/customers";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["staff", "owner"],
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, role, params, requestId }) => {
    await unlockCustomerAccount({
      restaurantId,
      customerId: params.id ?? "",
      actorId: userId!,
      actorRole: role!,
      requestId,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  },
);
