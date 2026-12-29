import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { getSiteContextOrNull, requireSiteContext } from "@/platform/siteContext";
import { PhoneIcon } from "@/ui/SiteIcons";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const ctx = await getSiteContextOrNull();
  if (!ctx) {
    return { title: "Restaurant not found" };
  }
  const { restaurant, origin } = ctx;
  const suffix = restaurant.tagline ? ` — ${restaurant.tagline}` : "";
  return {
    title: {
      default: `${restaurant.name}${suffix}`,
      template: `%s | ${restaurant.name}`,
    },
    description:
      restaurant.content.story.slice(0, 155) ||
      `${restaurant.name} menu, opening hours, directions, and guest rewards.`,
    metadataBase: new URL(origin),
  };
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { restaurant, themeStyle } = await requireSiteContext();
  const telHref = restaurant.content.phone
    ? `tel:${restaurant.content.phone.replace(/\s+/g, "")}`
    : null;
  const showGalleryLink = restaurant.sections.gallery && restaurant.gallery.length > 0;

  return (
    <div
      style={themeStyle as CSSProperties}
      className="min-h-dvh flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]"
    >
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Header: max 56px tall, single clean bar, zero overlap (DESIGN.md §6). */}
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--color-border)] bg-[var(--color-bg)]">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="font-display text-xl font-semibold text-[var(--color-primary)] leading-none truncate min-h-12 flex items-center"
          >
            {restaurant.name}
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2 shrink-0">
            <Link
              href="/menu"
              className="press-control inline-flex min-h-12 items-center px-3 text-sm font-medium text-[var(--color-text)] hover:text-[var(--color-primary)] rounded-lg"
            >
              Menu
            </Link>
            {telHref ? (
              <a
                href={telHref}
                className="press-control inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--color-primary)] px-4 text-sm font-medium text-[var(--color-primary-contrast)]"
              >
                <PhoneIcon className="h-3.5 w-3.5" />
                <span>Call</span>
              </a>
            ) : (
              <Link
                href="/visit"
                className="press-control inline-flex min-h-10 items-center rounded-full bg-[var(--color-primary)] px-4 text-sm font-medium text-[var(--color-primary-contrast)]"
              >
                Visit
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main id="main-content" className="flex-1 page-fade">
        {children}
      </main>

      <footer className="mt-12 border-t border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-sm">
              <p className="font-display text-lg font-semibold text-[var(--color-primary)]">
                {restaurant.name}
              </p>
              {restaurant.tagline && (
                <p className="mt-1 text-sm text-[var(--color-muted)]">{restaurant.tagline}</p>
              )}
              {restaurant.content.address && (
                <p className="mt-2 text-sm text-[var(--color-muted)] leading-relaxed">
                  {restaurant.content.address}
                </p>
              )}
            </div>

            <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm">
              <Link href="/menu" className="min-h-12 flex items-center text-[var(--color-text)] hover:text-[var(--color-primary)]">
                Menu
              </Link>
              <Link href="/rewards/login" className="min-h-12 flex items-center text-[var(--color-text)] hover:text-[var(--color-primary)]">
                Rewards login
              </Link>
              {showGalleryLink && (
                <Link href="/gallery" className="min-h-12 flex items-center text-[var(--color-text)] hover:text-[var(--color-primary)]">
                  Gallery
                </Link>
              )}
              <Link href="/about" className="min-h-12 flex items-center text-[var(--color-text)] hover:text-[var(--color-primary)]">
                About
              </Link>
              <Link href="/visit" className="min-h-12 flex items-center text-[var(--color-text)] hover:text-[var(--color-primary)]">
                Visit &amp; hours
              </Link>
              <Link href="/privacy" className="min-h-12 flex items-center text-[var(--color-muted)] hover:text-[var(--color-text)]">
                Privacy
              </Link>
              <Link href="/terms" className="min-h-12 flex items-center text-[var(--color-muted)] hover:text-[var(--color-text)]">
                Terms
              </Link>
            </nav>
          </div>

          <div className="mt-8 border-t border-[var(--color-border)] pt-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-xs text-[var(--color-muted)]">
            <p>&copy; {new Date().getUTCFullYear()} {restaurant.name}</p>
            {restaurant.isSampleDemo && (
              <p>Sample demo data — replace details, prices, and photos before live launch.</p>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
