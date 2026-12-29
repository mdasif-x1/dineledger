import { listCategories, listMenuItemsPaginated } from "@/modules/menu";
import { requirePageSession } from "@/platform/pageAuth";
import { OwnerMenuClient } from "@/ui/OwnerMenuClient";

export const dynamic = "force-dynamic";

export default async function OwnerMenuPage() {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const [cats, itemsPage] = await Promise.all([
    listCategories(tenant.id, { includeArchived: true }),
    listMenuItemsPaginated(tenant.id, { limit: 100 }),
  ]);

  return (
    <OwnerMenuClient
      initialCategories={cats}
      initialItems={itemsPage.items.map((i) => ({
        id: i.id,
        categoryId: i.categoryId,
        name: i.name,
        description: i.description,
        pricePaise: i.pricePaise,
        diet: i.diet,
        featured: i.featured,
        available: i.available,
        archived: i.archived,
        sort: i.sort,
      }))}
    />
  );
}
