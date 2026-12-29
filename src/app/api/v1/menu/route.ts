import { NextResponse } from "next/server";
import { getPublicMenu } from "@/modules/menu";
import { withGuard } from "@/platform/guard";

export const GET = withGuard(
  {
    public: true,
    allowWhenSuspended: true,
    rateLimit: { name: "public_menu", points: 300, durationSeconds: 60 },
    rateLimitKeyBy: "ip",
    cacheControl: "public, max-age=60, stale-while-revalidate=300",
  },
  async ({ restaurantId }) => {
    const menu = await getPublicMenu(restaurantId);
    return NextResponse.json(menu, { status: 200 });
  },
);
