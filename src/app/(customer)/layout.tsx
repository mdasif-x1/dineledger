import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { getSiteContextOrNull, requireSiteContext } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const ctx = await getSiteContextOrNull();
  if (!ctx) return { title: "Rewards" };
  return {
    title: {
      default: `Rewards | ${ctx.restaurant.name}`,
      template: `%s | ${ctx.restaurant.name}`,
    },
  };
}

export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const { restaurant, themeStyle } = await requireSiteContext();
  return (
    <div
      style={themeStyle as CSSProperties}
      className="min-h-dvh flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]"
    >
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--color-border)] bg-[var(--color-bg)]">
        <div className="mx-auto flex h-full max-w-2xl items-center justify-between gap-3 px-4">
          <Link
            href="/"
            className="font-display text-xl font-semibold text-[var(--color-primary)] truncate min-h-12 flex items-center"
          >
            {restaurant.name}
          </Link>
          <nav className="flex items-center gap-2 shrink-0">
            <Link
              href="/menu"
              className="inline-flex min-h-12 items-center px-3 text-sm font-medium text-[var(--color-text)] hover:text-[var(--color-primary)]"
            >
              Menu
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1 mx-auto w-full max-w-2xl px-4 py-8">{children}</main>
      <footer className="border-t border-[var(--color-border)] py-5 text-center text-xs text-[var(--color-muted)] px-4">
        <Link href="/terms" className="underline hover:text-[var(--color-text)]">
          Loyalty terms
        </Link>
        {" · "}
        <Link href="/privacy" className="underline hover:text-[var(--color-text)]">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
