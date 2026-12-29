import { NextResponse } from "next/server";
import { siteSettingsSchema, updateSiteSettings } from "@/modules/restaurant";
import { writeAuditLog } from "@/platform/audit";
import { AppError } from "@/platform/errors";
import { withGuard } from "@/platform/guard";
import { buildTenantUploadFolder } from "@/platform/images";
import { loadSessionFromRequest } from "@/platform/session";

export const PUT = withGuard(
  {
    roles: ["owner"],
    bodySchema: siteSettingsSchema,
    sessionLoader: loadSessionFromRequest,
  },
  async ({ restaurantId, userId, body, requestId }) => {
    if (body.offers) {
      const prefix = `${buildTenantUploadFolder(restaurantId, "site")}/`;
      for (const offer of body.offers) {
        if (offer.image && (!offer.image.startsWith(prefix) || offer.image.includes(".."))) {
          throw new AppError("FORBIDDEN", "Offer image asset does not belong to this restaurant.");
        }
      }
    }

    const updated = await updateSiteSettings(restaurantId, body);
    await writeAuditLog({
      restaurantId,
      actorId: userId!,
      role: "owner",
      action: "SITE_SETTINGS_UPDATED",
      targetId: restaurantId,
      after: { fields: Object.keys(body) },
      requestId,
    });
    return NextResponse.json({ site: updated }, { status: 200 });
  },
);
