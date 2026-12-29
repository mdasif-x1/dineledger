import { getOwnerCustomersList } from "@/modules/reports";
import { requirePageSession } from "@/platform/pageAuth";
import { OwnerCustomersClient } from "@/ui/OwnerCustomersClient";

export const dynamic = "force-dynamic";

export default async function OwnerCustomersPage() {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const page = await getOwnerCustomersList(tenant.id, { limit: 25 });
  return (
    <OwnerCustomersClient initialItems={page.items} initialNextCursor={page.nextCursor} />
  );
}
