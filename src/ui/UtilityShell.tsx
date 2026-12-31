"use client";

import Link from "next/link";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { apiRequest } from "./apiClient";

const portalDisplayFont = Cormorant_Garamond({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--portal-font-display",
  display: "swap",
});

const portalSansFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--portal-font-sans",
  display: "swap",
});

export interface UtilityNavItem {
  href: string;
  label: string;
}

export function UtilityShell(props: {
  title: string;
  subtitle: string;
  navItems: readonly UtilityNavItem[];
  logoutRedirect: string;
  banner?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    await apiRequest("/api/v1/auth/logout", { method: "POST" });
    router.push(props.logoutRedirect);
    router.refresh();
  }

  return (
    <div
      className={`portal-shell ${portalDisplayFont.variable} ${portalSansFont.variable} min-h-dvh bg-[#faf6ef] text-[#0f172a]`}
      style={{ fontFamily: "var(--portal-font-sans), system-ui, -apple-system, sans-serif" }}
    >
      <div className="flex min-h-dvh flex-col lg:flex-row">
        {/* Desktop left rail — Deep Nawabi umber-crimson with antique gold accents */}
        <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#fbbf24]/20 lg:bg-gradient-to-b lg:from-[#3f1414] lg:via-[#4a1815] lg:to-[#240b0b] lg:text-white">
          <div className="border-b border-[#fbbf24]/20 px-5 py-5 flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#fbbf24]/60 bg-[#fbbf24]/15 text-[#fbbf24] shrink-0" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 19V11c0-3.5 3.2-5.5 7-8 3.8 2.5 7 4.5 7 8v8" />
                <path d="M8.5 14.5h7a3.5 3.5 0 0 1-7 0Z" fill="currentColor" fillOpacity="0.22" />
                <path d="M7.5 14.5h9" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#fbbf24]">
                {props.subtitle}
              </p>
              <p className="portal-display mt-0.5 text-lg leading-tight text-white truncate">
                {props.title}
              </p>
            </div>
          </div>
          <nav aria-label="Workspace" className="flex-1 space-y-1 p-3">
            {props.navItems.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/staff" &&
                  item.href !== "/owner" &&
                  item.href !== "/admin" &&
                  pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-10 items-center rounded-full px-4 text-xs font-bold uppercase tracking-[0.08em] transition-colors ${
                    active
                      ? "bg-[#fbbf24] text-[#0f172a] shadow-sm"
                      : "text-white/85 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="border-t border-[#fbbf24]/20 p-3">
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex min-h-10 w-full items-center justify-center rounded-full border border-[#fbbf24]/40 bg-white/5 px-4 text-xs font-bold uppercase tracking-[0.1em] text-white hover:bg-white/15 disabled:opacity-60 transition"
            >
              {loggingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </aside>

        {/* Mobile header + scrollable nav */}
        <header className="sticky top-0 z-30 border-b border-[#fbbf24]/25 bg-gradient-to-r from-[#3f1414] via-[#4a1815] to-[#240b0b] text-white lg:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <div className="min-w-0">
              <p className="portal-display truncate text-base text-white">{props.title}</p>
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-[#fbbf24]">
                {props.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="min-h-9 shrink-0 rounded-full border border-[#fbbf24]/40 bg-white/10 px-3.5 text-[11px] font-bold uppercase tracking-wider text-white"
            >
              Sign out
            </button>
          </div>
          <nav
            aria-label="Workspace mobile"
            className="flex gap-1.5 overflow-x-auto border-t border-white/10 bg-[#240b0b] px-3 py-2"
          >
            {props.navItems.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/staff" &&
                  item.href !== "/owner" &&
                  item.href !== "/admin" &&
                  pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${
                    active ? "bg-[#fbbf24] text-[#0f172a]" : "bg-white/10 text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 min-w-0 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {props.banner}
          {props.children}
        </main>
      </div>
    </div>
  );
}

export function StatusBanner(props: {
  tone: "error" | "warning" | "success" | "info";
  title?: string;
  message: string;
  requestId?: string;
  onRetry?: () => void;
}) {
  const styles = {
    error: "border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]",
    warning: "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]",
    success: "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]",
    info: "border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]",
  }[props.tone];

  return (
    <div role="status" className={`rounded-2xl border p-3.5 text-sm shadow-xs ${styles}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {props.title && <p className="font-semibold">{props.title}</p>}
          <p className={props.title ? "mt-0.5" : ""}>{props.message}</p>
          {props.requestId && (
            <p className="mt-1 font-mono text-xs opacity-80">Request ID: {props.requestId}</p>
          )}
        </div>
        {props.onRetry && (
          <button
            type="button"
            onClick={props.onRetry}
            className="min-h-9 shrink-0 rounded-full border border-current px-3.5 text-xs font-semibold"
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
