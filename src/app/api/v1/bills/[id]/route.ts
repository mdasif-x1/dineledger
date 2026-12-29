import { NextResponse } from "next/server";
import { editBill, patchBillSchema } from "@/modules/billing";
import { AppError } from "@/platform/errors";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const PATCH = withGuard(
  {
    roles: ["staff", "owner"],
    bodySchema: patchBillSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, role, body, params, requestId }) => {
    const billId = params.id;
    if (!billId) throw new AppError("VALIDATION", "Bill ID is required.");
    const bill = await editBill({
      restaurantId,
      billId,
      items: body.items,
      tableLabel: body.tableLabel,
      version: body.version,
      actorId: userId ?? "unknown",
      actorRole: role ?? "staff",
      requestId,
    });
    return NextResponse.json({ bill }, { status: 200 });
  },
);
