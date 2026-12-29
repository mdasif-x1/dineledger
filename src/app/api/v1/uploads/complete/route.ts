import { NextResponse } from "next/server";
import { withGuard } from "@/platform/guard";
import { uploadCompleteSchema, verifyAndFinalizeUpload } from "@/platform/images";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["owner"],
    bodySchema: uploadCompleteSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, body }) => {
    const asset = await verifyAndFinalizeUpload(restaurantId, body);
    return NextResponse.json({ asset }, { status: 200 });
  },
);
