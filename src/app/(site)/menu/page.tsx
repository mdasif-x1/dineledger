import type { Metadata } from "next";
import { resolveImage } from "@/lib/imageUrl";
import { formatInr } from "@/lib/money";
import { getPublicMenu } from "@/modules/menu";
import { requireSiteContext } from "@/platform/siteContext";
import { MenuBrowser, type PublicMenuCategoryView } from "@/ui/MenuBrowser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Menu",
};

export default async function MenuPage() {
  const { restaurant } = await requireSiteContext();
  const menu = await getPublicMenu(restaurant.id);

  const viewCategories: PublicMenuCategoryView[] = menu.categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    items: cat.items.map((item) => {
      const img = resolveImage(item.image?.publicId);
      return {
        id: item.id,
        name: item.name,
        description: item.description,
        priceFormatted: formatInr(item.pricePaise),
        diet: item.diet,
        imgSrc: img?.src ?? null,
        imgSrcSet: img?.srcSet ?? null,
        imgAlt: item.image?.alt ?? item.name,
      };
    }),
  }));

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="font-display text-[clamp(30px,6vw,48px)] font-semibold text-[var(--color-primary)]">
        Menu
      </h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        View-only menu. Please order at the table or counter.
      </p>

      <div className="mt-6">
        {viewCategories.length === 0 ? (
          <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
            <p className="font-display text-xl font-semibold text-[var(--color-text)]">
              Menu coming soon
            </p>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              No dishes are currently published for {restaurant.name}.
            </p>
          </div>
        ) : (
          <MenuBrowser categories={viewCategories} />
        )}
      </div>
    </div>
  );
}
