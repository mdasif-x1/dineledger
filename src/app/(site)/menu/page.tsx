import type { Metadata } from "next";
import { cookies } from "next/headers";
import { resolveImage } from "@/lib/imageUrl";
import { formatInr } from "@/lib/money";
import { getPublicMenu } from "@/modules/menu";
import { listMySessionOrders, TABLE_SESSION_COOKIE } from "@/modules/ordering";
import { requireSiteContext } from "@/platform/siteContext";
import {
  MenuBrowser,
  type PublicMenuCategoryView,
  type TableOrderView,
  type TableSessionBanner,
} from "@/ui/MenuBrowser";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Menu",
};

export default async function MenuPage(props: {
  searchParams?: Promise<{ tableStatus?: string }>;
}) {
  const { restaurant } = await requireSiteContext();
  const [menu, ck, sp] = await Promise.all([
    getPublicMenu(restaurant.id),
    cookies(),
    props.searchParams ?? Promise.resolve({} as { tableStatus?: string }),
  ]);
  const sessionSecret = ck.get(TABLE_SESSION_COOKIE)?.value ?? null;
  const { session: activeTable, orders: rawOrders } = await listMySessionOrders({
    restaurantId: restaurant.id,
    sessionSecret,
  });

  const initialTableSession: TableSessionBanner | null = activeTable
    ? {
        tableLabel: activeTable.tableLabel,
        expiresAt: activeTable.expiresAt.toISOString(),
      }
    : null;

  const initialOrders: TableOrderView[] = rawOrders.map((o) => ({
    id: o.id,
    tableLabel: o.tableLabel,
    items: o.items,
    subtotalPaise: o.subtotalPaise,
    status: o.status,
    prepMinutes: o.prepMinutes,
    note: o.note,
    createdAt: o.createdAt.toISOString(),
  }));

  const viewCategories: PublicMenuCategoryView[] = menu.categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    items: cat.items.map((item) => {
      const img = resolveImage(item.image?.publicId);
      return {
        id: item.id,
        name: item.name,
        description: item.description,
        pricePaise: item.pricePaise,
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
            {initialTableSession
              ? `Seated at Table ${initialTableSession.tableLabel} — tap + to add dishes and send your order.`
              : sp.tableStatus === "suspended"
                ? "Online ordering is temporarily paused for this restaurant."
                : "View-only menu. Please order at the table or counter."}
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
          <MenuBrowser
            categories={viewCategories}
            initialTableSession={initialTableSession}
            initialOrders={initialOrders}
          />
        )}
      </div>
    </div>
  );
}
