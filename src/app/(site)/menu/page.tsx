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
      {/* Condensed crimson masthead matching 02-set-your-own-table.png */}
      <section className="bg-gradient-to-b from-[#faf6ef] to-white border-b border-[#e2e8f0] py-10 sm:py-14">
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#991b1b]">
            {restaurant.name}
          </p>
          <h1 className="font-display mt-1 text-[clamp(44px,8vw,72px)] uppercase leading-[0.95] text-[#991b1b]">
            {initialTableSession ? "Set Your Own Table" : "The Menu"}
          </h1>
          <p className="mt-3 text-sm text-[#475569]">
            {initialTableSession
              ? `Seated at Table ${initialTableSession.tableLabel} — tap + to add dishes and send your order.`
              : sp.tableStatus === "suspended"
                ? "Online ordering is temporarily paused for this restaurant."
                : "Browse our full kitchen selection. Scan a table QR code to order."}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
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
