"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PhoneIcon } from "@/ui/SiteIcons";

export function SiteHeaderNav({
  restaurantName,
  showGalleryLink,
  telHref,
}: {
  restaurantName: string;
  showGalleryLink: boolean;
  telHref: string | null;
}) {
  const pathname = usePathname() ?? "/";

  const navItemClass = (href: string) => {
    const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
    return active
      ? "inline-flex h-8 items-center rounded-full bg-[#fbbf24] px-4 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0f172a] transition"
      : "inline-flex h-8 items-center rounded-full px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-white hover:text-[#fbbf24] transition";
  };

  return (
    <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-2 rounded-full border border-[#fbbf24]/50 bg-gradient-to-r from-[#3f1414] via-[#5c2415] to-[#3f1414] px-3 sm:px-5 text-white shadow-[0_8px_28px_rgba(0,0,0,0.32)]">
      <Link
        href="/"
        className="font-display text-xl sm:text-2xl uppercase tracking-wide text-white leading-none truncate flex items-center gap-2 shrink-0"
      >
        <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#fbbf24]" aria-hidden="true" />
        {restaurantName}
      </Link>

      <nav aria-label="Primary" className="hidden md:flex items-center gap-1 lg:gap-2">
        <Link href="/" className={navItemClass("/")}>
          Home
        </Link>
        <Link href="/menu" className={navItemClass("/menu")}>
          Menu
        </Link>
        {showGalleryLink && (
          <Link href="/gallery" className={navItemClass("/gallery")}>
            Gallery
          </Link>
        )}
        <Link href="/about" className={navItemClass("/about")}>
          Kitchen
        </Link>
      </nav>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <Link
          href="/menu"
          className={`md:hidden ${navItemClass("/menu")}`}
        >
          Menu
        </Link>
        <Link
          href="/visit"
          className={
            pathname.startsWith("/visit")
              ? "hidden sm:inline-flex h-8 items-center rounded-full bg-[#fbbf24] px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#0f172a] transition"
              : "hidden sm:inline-flex h-8 items-center rounded-full border border-[#fbbf24]/60 px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-white hover:bg-white/10 transition"
          }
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
  );
}
