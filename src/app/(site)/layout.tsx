import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Bebas_Neue, Plus_Jakarta_Sans } from "next/font/google";
import { getSiteContextOrNull, requireSiteContext } from "@/platform/siteContext";
import { PhoneIcon } from "@/ui/SiteIcons";

const siteDisplayFont = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--site-font-display",
  display: "swap",
});

const siteSansFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--site-font-sans",
  display: "swap",
});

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
      className={`site-shell ${siteDisplayFont.variable} ${siteSansFont.variable} min-h-dvh flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]`}
    >
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Floating pill navbar matching 01-hero-rotating-table.png */}
      <header className="sticky top-0 z-30 bg-[#3f1414]/95 backdrop-blur-md px-3 py-2.5 sm:px-6">
        <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-2 rounded-full border border-[#fbbf24]/55 bg-gradient-to-r from-[#7f1d1d] via-[#991b1b] to-[#7f1d1d] px-3 sm:px-5 text-white shadow-[0_8px_28px_rgba(0,0,0,0.28)]">
          <Link
            href="/"
            className="font-display text-xl sm:text-2xl uppercase tracking-wide text-white leading-none truncate flex items-center gap-2 shrink-0"
          >
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#fbbf24]" aria-hidden="true" />
            {restaurant.name}
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1 lg:gap-2">
            <Link
              href="/"
              className="inline-flex h-8 items-center rounded-full bg-[#fbbf24] px-4 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0f172a]"
            >
              Home
            </Link>
            <Link
              href="/menu"
              className="inline-flex h-8 items-center rounded-full px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-white hover:text-[#fbbf24]"
            >
              Menu
            </Link>
            {showGalleryLink && (
              <Link
                href="/gallery"
                className="inline-flex h-8 items-center rounded-full px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-white hover:text-[#fbbf24]"
              >
                Gallery
              </Link>
            )}
            <Link
              href="/about"
              className="inline-flex h-8 items-center rounded-full px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-white hover:text-[#fbbf24]"
            >
              Kitchen
            </Link>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/menu"
              className="md:hidden inline-flex h-8 items-center rounded-full px-2.5 text-[11px] font-bold uppercase tracking-wider text-white hover:text-[#fbbf24]"
            >
              Menu
            </Link>
            <Link
              href="/visit"
              className="hidden sm:inline-flex h-8 items-center rounded-full border border-[#fbbf24]/60 px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-white hover:bg-white/10"
            >
              Visit
            </Link>
            {telHref ? (
              <a
                href={telHref}
                className="inline-flex h-9 items-center gap-2 rounded-full bg-[#fbbf24] pl-3.5 pr-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#0f172a] shadow"
              >
                <span>Call</span>
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#7f1d1d] text-white">
                  <PhoneIcon className="h-3 w-3" />
                </span>
              </a>
            ) : (
              <Link
                href="/visit"
                className="inline-flex h-9 items-center gap-2 rounded-full bg-[#fbbf24] pl-3.5 pr-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#0f172a] shadow"
              >
                <span>Visit</span>
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#7f1d1d] text-white text-xs">
                  &rarr;
                </span>
              </Link>
            )}
          </div>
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
