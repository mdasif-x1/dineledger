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
    <div>
      {/* Dark broadsheet menu masthead */}
      <section className="hero-band border-b border-[var(--color-band-line)] py-10 sm:py-14">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <p className="chapter-label text-[var(--color-accent)]">{restaurant.name}</p>
          <h1 className="font-display mt-2 text-[clamp(36px,7vw,56px)] font-semibold text-[var(--color-band-ink)] leading-tight">
            Menu
          </h1>
          <div className="rule-diamond rule-diamond-dark mt-3 mx-auto max-w-xs" aria-hidden="true">
            <span className="rule-diamond-mark" />
          </div>
          <p className="mt-3 text-sm text-[var(--color-band-muted)]">
            View-only menu. Please order at the table or counter.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        {viewCategories.length === 0 ? (
          <div className="double-frame rounded-[16px] bg-[var(--color-surface)] p-10 text-center">
            <p className="font-display text-2xl font-semibold text-[var(--color-text)]">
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
