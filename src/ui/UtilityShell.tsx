"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { apiRequest } from "./apiClient";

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
      className="min-h-dvh bg-[#FAF4E8] text-[#1F1714]"
      style={{ fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}
    >
      <div className="flex min-h-dvh flex-col lg:flex-row">
        {/* Desktop left rail — Royal Dark Hospitality Rail with Brass/Gold accents */}
        <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#5D2230] lg:bg-[#340511] lg:text-[#FAF4E8]">
          <div className="border-b border-[#5D2230] px-5 py-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#F2B705]">
              {props.subtitle}
            </p>
            <p className="mt-1 text-base font-semibold leading-tight text-[#FAF4E8] truncate">
              {props.title}
            </p>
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
                  className={`flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#F2B705] text-[#1C1917] font-semibold"
                      : "text-[#E6D5C6] hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="border-t border-[#5D2230] p-3">
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex min-h-11 w-full items-center justify-center rounded-lg border border-[#5D2230] bg-white/5 px-3 text-sm font-medium text-[#FAF4E8] hover:bg-white/10 disabled:opacity-60"
            >
              {loggingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </aside>

        {/* Mobile header + scrollable nav */}
        <header className="sticky top-0 z-30 border-b border-[#5D2230] bg-[#340511] text-[#FAF4E8] lg:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#FAF4E8]">{props.title}</p>
              <p className="truncate text-[11px] uppercase tracking-[0.14em] text-[#F2B705]">
                {props.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="min-h-10 shrink-0 rounded-lg border border-[#5D2230] bg-white/5 px-3 text-xs font-medium text-[#FAF4E8]"
            >
              Sign out
            </button>
          </div>
          <nav
            aria-label="Workspace mobile"
            className="flex gap-1.5 overflow-x-auto border-t border-[#5D2230] bg-[#28040D] px-3 py-2"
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
                  className={`inline-flex min-h-10 shrink-0 items-center rounded-lg px-3 text-xs font-medium whitespace-nowrap ${
                    active ? "bg-[#F2B705] text-[#1C1917] font-semibold" : "bg-white/10 text-[#FAF4E8]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 min-w-0 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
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
    error: "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]",
    warning: "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]",
    success: "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]",
    info: "border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]",
  }[props.tone];

  return (
    <div role="status" className={`rounded-lg border p-3 text-sm ${styles}`}>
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
            className="min-h-10 shrink-0 rounded-lg border border-current px-3 text-xs font-medium"
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
