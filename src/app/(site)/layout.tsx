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
  const preset = restaurant.theme.preset || "editorial";
  const telHref = restaurant.content.phone
    ? `tel:${restaurant.content.phone.replace(/\s+/g, "")}`
    : null;
  const showGalleryLink = restaurant.sections.gallery && restaurant.gallery.length > 0;

  return (
    <div
      data-preset={preset}
      style={themeStyle as CSSProperties}
      className="min-h-dvh flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]"
    >
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Floating pill header inspired by premium hospitality reference */}
      <header className="sticky top-0 z-30 bg-[var(--color-band-deep)]/90 backdrop-blur-md px-3 py-2.5 sm:px-6">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-3 rounded-full border border-[var(--color-accent)]/40 bg-[#6b141a] px-4 text-[var(--color-band-ink)] shadow-lg">
          <Link
            href="/"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--color-band-ink)] leading-none truncate flex items-center gap-2"
          >
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--color-accent)]" aria-hidden="true" />
            {restaurant.name}
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2 shrink-0">
            <Link
              href="/menu"
              className="press-control inline-flex min-h-9 items-center px-3 text-xs sm:text-sm font-semibold uppercase tracking-wider text-[var(--color-band-ink)] hover:text-[var(--color-accent)] rounded-full"
            >
              Menu
            </Link>
            {telHref ? (
              <a
                href={telHref}
                className="press-control inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--color-accent)] px-4 text-sm font-semibold text-[var(--color-accent-contrast)]"
              >
                <PhoneIcon className="h-3.5 w-3.5" />
                <span>Call</span>
              </a>
            ) : (
              <Link
                href="/visit"
                className="press-control inline-flex min-h-10 items-center rounded-full bg-[var(--color-accent)] px-4 text-sm font-semibold text-[var(--color-accent-contrast)]"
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

      <footer className="band-deep border-t-2 border-[var(--color-brass)]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-sm">
              <p className="font-display text-2xl font-semibold text-[var(--color-accent)]">
                {restaurant.name}
              </p>
              {restaurant.tagline && (
                <p className="mt-2 text-sm text-[var(--color-band-muted)] leading-relaxed">
                  {restaurant.tagline}
                </p>
              )}
              {restaurant.content.address && (
                <p className="mt-3 text-sm text-[var(--color-band-ink)]/85 leading-relaxed">
                  {restaurant.content.address}
                </p>
              )}
            </div>

            <nav aria-label="Footer" className="grid grid-cols-2 gap-x-10 gap-y-1 text-sm">
              <Link href="/menu" className="min-h-11 flex items-center text-[var(--color-band-ink)] hover:text-[var(--color-accent)]">
                Menu
              </Link>
              <Link href="/rewards/login" className="min-h-11 flex items-center text-[var(--color-band-ink)] hover:text-[var(--color-accent)]">
                Rewards login
              </Link>
              {showGalleryLink && (
                <Link href="/gallery" className="min-h-11 flex items-center text-[var(--color-band-ink)] hover:text-[var(--color-accent)]">
                  Gallery
                </Link>
              )}
              <Link href="/about" className="min-h-11 flex items-center text-[var(--color-band-ink)] hover:text-[var(--color-accent)]">
                About
              </Link>
              <Link href="/visit" className="min-h-11 flex items-center text-[var(--color-band-ink)] hover:text-[var(--color-accent)]">
                Visit &amp; hours
              </Link>
              <Link href="/privacy" className="min-h-11 flex items-center text-[var(--color-band-muted)] hover:text-[var(--color-band-ink)]">
                Privacy
              </Link>
              <Link href="/terms" className="min-h-11 flex items-center text-[var(--color-band-muted)] hover:text-[var(--color-band-ink)]">
                Terms
              </Link>
            </nav>
          </div>

          <div className="mt-10 border-t border-[var(--color-band-line)] pt-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-xs text-[var(--color-band-muted)]">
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
