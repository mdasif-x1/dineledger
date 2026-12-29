import { requirePageSession } from "@/platform/pageAuth";
import { listRestaurantStaff } from "@/platform/staff";
import { OwnerStaffClient } from "@/ui/OwnerStaffClient";

export const dynamic = "force-dynamic";

export default async function OwnerStaffPage() {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const staff = await listRestaurantStaff(tenant.id);
  return <OwnerStaffClient initial={staff} />;
}
