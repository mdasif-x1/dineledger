import { NextResponse } from "next/server";
import { withGuard } from "@/platform/guard";
import { createSignedUpload, uploadSignSchema } from "@/platform/images";
import { loadSessionFromRequest } from "@/platform/session";

export const POST = withGuard(
  {
    roles: ["owner"],
    bodySchema: uploadSignSchema,
    sessionLoader: loadSessionFromRequest,
    rateLimit: { name: "uploads_sign", points: 40, durationSeconds: 600 },
    rateLimitKeyBy: "user",
  },
  async ({ restaurantId, body }) => {
    const signed = createSignedUpload(restaurantId, body);
    return NextResponse.json(signed, { status: 200 });
  },
);
