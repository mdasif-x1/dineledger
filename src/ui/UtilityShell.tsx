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
      className="min-h-dvh bg-[#F8FAFC] text-[#0F172A]"
      style={{ fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}
    >
      <div className="flex min-h-dvh flex-col lg:flex-row">
        {/* Desktop left rail */}
        <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E2E8F0] lg:bg-white">
          <div className="border-b border-[#E2E8F0] px-5 py-4">
            <p className="text-base font-semibold leading-tight text-[#0F172A] truncate">
              {props.title}
            </p>
            <p className="mt-0.5 text-xs text-[#475569]">{props.subtitle}</p>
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
                  className={`flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#0F172A] text-white"
                      : "text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="border-t border-[#E2E8F0] p-3">
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex min-h-11 w-full items-center justify-center rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-medium text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-60"
            >
              {loggingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </aside>

        {/* Mobile header + scrollable nav */}
        <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white lg:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#0F172A]">{props.title}</p>
              <p className="truncate text-xs text-[#475569]">{props.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="min-h-10 shrink-0 rounded-lg border border-[#CBD5E1] px-3 text-xs font-medium text-[#0F172A]"
            >
              Sign out
            </button>
          </div>
          <nav
            aria-label="Workspace mobile"
            className="flex gap-1 overflow-x-auto border-t border-[#F1F5F9] px-3 py-2"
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
                    active ? "bg-[#0F172A] text-white" : "bg-[#F1F5F9] text-[#334155]"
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
