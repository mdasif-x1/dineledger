import { NextResponse } from "next/server";
import {
  campaignSettingsSchema,
  getActiveCampaignRules,
  updateCampaignRules,
} from "@/modules/loyalty";
import { withGuard } from "@/platform/guard";
import { loadSessionFromRequest } from "@/platform/session";

export const GET = withGuard(
  {
    roles: ["owner"],
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId }) => {
    const campaign = await getActiveCampaignRules(restaurantId);
    return NextResponse.json({ campaign }, { status: 200 });
  },
);

export const PUT = withGuard(
  {
    roles: ["owner"],
    bodySchema: campaignSettingsSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, role, body, requestId }) => {
    const campaign = await updateCampaignRules({
      restaurantId,
      input: body,
      actorId: userId ?? "unknown",
      actorRole: role ?? "owner",
      requestId,
    });
    return NextResponse.json({ campaign }, { status: 200 });
  },
);
