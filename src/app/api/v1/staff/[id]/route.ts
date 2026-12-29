import { NextResponse } from "next/server";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";
import { updateStaffAccount, updateStaffSchema } from "@/platform/staff";

export const PATCH = withGuard(
  {
    roles: ["owner"],
    bodySchema: updateStaffSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, params, body, requestId }) => {
    const staff = await updateStaffAccount({
      restaurantId,
      staffUserId: params.id ?? "",
      actorId: userId!,
      requestId,
      input: body,
    });
    return NextResponse.json({ staff }, { status: 200 });
  },
);
