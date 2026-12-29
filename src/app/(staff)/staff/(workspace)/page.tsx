import { getPublicMenu } from "@/modules/menu";
import { requirePageSession } from "@/platform/pageAuth";
import { StaffBillingClient } from "@/ui/StaffBillingClient";

export const dynamic = "force-dynamic";

export default async function StaffBillingPage() {
  const { tenant } = await requirePageSession({
    roles: ["staff", "owner"],
    loginPath: "/staff/login",
    changeSecretPath: "/staff/change-password",
  });
  const menu = await getPublicMenu(tenant.id);

  return (
    <StaffBillingClient
      restaurantId={tenant.id}
      categories={menu.categories.map((c) => ({
        id: c.id,
        name: c.name,
        items: c.items.map((i) => ({
          id: i.id,
          name: i.name,
          pricePaise: i.pricePaise,
          diet: i.diet,
        })),
      }))}
    />
  );
}
