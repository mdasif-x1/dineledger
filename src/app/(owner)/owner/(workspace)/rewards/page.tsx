import { getActiveCampaignRules } from "@/modules/loyalty";
import { requirePageSession } from "@/platform/pageAuth";
import { OwnerRewardsClient } from "@/ui/OwnerRewardsClient";

export const dynamic = "force-dynamic";

export default async function OwnerRewardsPage() {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const active = await getActiveCampaignRules(tenant.id);

  // PRD §4.4 defaults when no campaign exists yet.
  return (
    <OwnerRewardsClient
      initial={
        active
          ? {
              version: active.version,
              active: true,
              visitsRequired: active.visitsRequired,
              cycleDays: active.cycleDays,
              rateBps: active.rateBps,
              capPaise: active.capPaise,
              floorPaise: active.floorPaise,
              rewardValidDays: active.rewardValidDays,
              minBillPaise: active.minBillPaise,
              minRedeemMultiplier: active.minRedeemMultiplier,
            }
          : {
              active: true,
              visitsRequired: 6,
              cycleDays: 60,
              rateBps: 600,
              capPaise: 30_000,
              floorPaise: 0,
              rewardValidDays: 30,
              minBillPaise: 0,
              minRedeemMultiplier: 2,
            }
      }
    />
  );
}
