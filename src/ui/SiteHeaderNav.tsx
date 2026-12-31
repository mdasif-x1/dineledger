"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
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
  const [mobileOpen, setMobileOpen] = useState(false);

  // Track browser Back/Forward so popstate keeps native scroll restoration
  const isPopStateRef = useRef(false);
  const prevPathRef = useRef(pathname);

  useEffect(() => {
    const onPopState = () => {
      isPopStateRef.current = true;
      setMobileOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      if (isPopStateRef.current) {
        isPopStateRef.current = false;
        return;
      }
      if (!window.location.hash) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    }
  }, [pathname]);

  const handleSamePageClick = (href: string) => {
    setMobileOpen(false);
    const hashIdx = href.indexOf("#");
    if (hashIdx !== -1) {
      const targetPath = href.slice(0, hashIdx) || "/";
      const targetId = href.slice(hashIdx + 1);
      if (pathname === targetPath) {
        const el = document.getElementById(targetId);
        if (el) {
          const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          el.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" });
        }
      }
      return;
    }
    if (pathname === href) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, left: 0, behavior: reduced ? "instant" : "smooth" });
    }
  };

  // Gliding hover pill state (desktop nav)
  const navRef = useRef<HTMLElement | null>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [hoverPill, setHoverPill] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/menu", label: "Menu" },
    ...(showGalleryLink ? [{ href: "/gallery", label: "Gallery" }] : []),
    { href: "/#kitchen", label: "Kitchen" },
  ];

  const isActive = useCallback(
    (href: string) => {
      if (href === "/") return pathname === "/";
      if (href.startsWith("/#")) return false;
      return pathname.startsWith(href);
    },
    [pathname],
  );

  const movePillTo = (href: string) => {
    const el = linkRefs.current[href];
    const navEl = navRef.current;
    if (!el || !navEl) return;
    const navRect = navEl.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    setHoverPill({
      left: elRect.left - navRect.left,
      width: elRect.width,
      visible: true,
    });
  };

  const clearHoverPill = () => {
    setHoverPill((prev) => ({ ...prev, visible: false }));
  };

  const navItemClass = (href: string) =>
    isActive(href)
      ? "relative z-10 inline-flex h-8 items-center rounded-full bg-[#fbbf24] px-4 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      : "relative z-10 inline-flex h-8 items-center rounded-full px-3.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbf24]";

  return (
    <div className="relative mx-auto max-w-6xl">
      <div className="flex h-13 items-center justify-between gap-2 rounded-full border border-[#fbbf24]/50 bg-gradient-to-r from-[#3f1414] via-[#5c2415] to-[#3f1414] px-3 sm:px-5 text-white shadow-[0_8px_28px_rgba(0,0,0,0.32)]">
        <Link
          href="/"
          onClick={() => handleSamePageClick("/")}
          className="font-display text-xl sm:text-2xl uppercase tracking-wide text-white leading-none truncate flex items-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#fbbf24] rounded-full"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#fbbf24]/70 bg-gradient-to-b from-[#fbbf24]/20 to-[#fbbf24]/5 text-[#fbbf24] shadow-[inset_0_1px_4px_rgba(251,191,36,0.25)] shrink-0" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              {/* Nawabi Mehrab Arch & Royal Handi */}
              <path d="M5 19V11c0-3.5 3.2-5.5 7-8 3.8 2.5 7 4.5 7 8v8" />
              <path d="M8.5 14.5h7a3.5 3.5 0 0 1-7 0Z" fill="currentColor" fillOpacity="0.22" />
              <path d="M7.5 14.5h9" />
              <path d="M10 11.5c0-1 .8-1.5.5-2.5M14 11.5c0-1 .8-1.5.5-2.5" />
            </svg>
          </span>
          {restaurantName}
        </Link>

        <nav
          ref={navRef}
          aria-label="Primary"
          onMouseLeave={clearHoverPill}
          className="relative hidden md:flex items-center gap-1 lg:gap-1.5"
        >
          <span
            aria-hidden="true"
            style={{
              width: hoverPill.width,
              transform: `translateX(${hoverPill.left}px)`,
              opacity: hoverPill.visible ? 1 : 0,
            }}
            className="nav-glide-pill nav-glide-hover-only pointer-events-none absolute left-0 top-0 h-8 rounded-full bg-white/15"
          />
          {navLinks.map((item) => (
            <Link
              key={item.href}
              ref={(el) => {
                linkRefs.current[item.href] = el;
              }}
              href={item.href}
              onClick={() => handleSamePageClick(item.href)}
              onMouseEnter={() => movePillTo(item.href)}
              onFocus={() => movePillTo(item.href)}
              onBlur={clearHoverPill}
              className={navItemClass(item.href)}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Link
            href="/visit"
            onClick={() => handleSamePageClick("/visit")}
            className={
              pathname.startsWith("/visit")
                ? "hidden md:inline-flex h-8 items-center rounded-full bg-[#fbbf24] px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#0f172a] transition-colors duration-200"
                : "hidden md:inline-flex h-8 items-center rounded-full border border-[#fbbf24]/60 px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-white hover:bg-white/15 transition-colors duration-200"
            }
          >
            Visit
          </Link>
          {telHref ? (
            <a
              href={telHref}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-[#fbbf24] pl-3.5 pr-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#0f172a] shadow hover:bg-white transition-colors duration-200"
            >
              <span>Call</span>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#7f1d1d] text-white">
                <PhoneIcon className="h-3 w-3" />
              </span>
            </a>
          ) : (
            <Link
              href="/visit"
              onClick={() => handleSamePageClick("/visit")}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-[#fbbf24] pl-3.5 pr-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#0f172a] shadow hover:bg-white transition-colors duration-200"
            >
              <span>Visit</span>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#7f1d1d] text-white text-xs">
                &rarr;
              </span>
            </Link>
          )}
          <button
            type="button"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((o) => !o)}
            className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#fbbf24]/50 bg-white/10 text-white"
          >
            {mobileOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden mt-2 rounded-2xl border border-[#fbbf24]/40 bg-[#3f1414] p-3 text-white shadow-2xl"
        >
          <div className="grid grid-cols-2 gap-2">
            {[...navLinks, { href: "/visit", label: "Visit & Hours" }].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => handleSamePageClick(item.href)}
                className={`flex min-h-10 items-center justify-center rounded-xl px-3 text-xs font-bold uppercase tracking-wider ${
                  isActive(item.href)
                    ? "bg-[#fbbf24] text-[#0f172a]"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
