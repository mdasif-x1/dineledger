import { listStaffOrdersQueue } from "@/modules/ordering";
import { requirePageSession } from "@/platform/pageAuth";
import { StaffOrdersClient } from "@/ui/StaffOrdersClient";

export const dynamic = "force-dynamic";

export default async function StaffOrdersPage() {
  const { tenant } = await requirePageSession({
    roles: ["staff", "owner"],
    loginPath: "/staff/login",
    changeSecretPath: "/staff/change-password",
  });

  const orders = await listStaffOrdersQueue({
    restaurantId: tenant.id,
    status: "active",
    limit: 50,
  });

  return (
    <StaffOrdersClient
      initialOrders={orders.map((o) => ({
        ...o,
        createdAt: o.createdAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
      }))}
    />
  );
}
