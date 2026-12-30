import { getRestaurantTables } from "@/modules/ordering";
import { requirePageSession } from "@/platform/pageAuth";
import { OwnerTablesClient } from "@/ui/OwnerTablesClient";

export const dynamic = "force-dynamic";

export default async function OwnerTablesPage() {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });

  const tables = await getRestaurantTables(tenant.id);

  return (
    <OwnerTablesClient
      restaurantName={tenant.name}
      primaryOrigin={`https://${tenant.domains[0] ?? "localhost"}`}
      initialTables={tables.map((t) => ({
        id: t.id,
        label: t.label,
        active: t.active,
        createdAt: t.createdAt.toISOString(),
      }))}
    />
  );
}
