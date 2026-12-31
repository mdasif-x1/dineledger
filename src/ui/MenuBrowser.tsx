"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { DietType } from "@/modules/menu/schema";
import { apiRequest, formatRupeesFromPaise } from "./apiClient";

export interface PublicMenuCategoryView {
  id: string;
  name: string;
  items: Array<{
    id: string;
    name: string;
    description: string;
    pricePaise?: number;
    priceFormatted: string;
    diet: DietType;
    imgSrc: string | null;
    imgSrcSet: string | null;
    imgAlt: string;
  }>;
}

export interface TableSessionBanner {
  tableLabel: string;
  expiresAt: string;
}

export interface TableOrderView {
  id: string;
  tableLabel: string;
  items: Array<{ itemId: string; name: string; unitPaise: number; qty: number }>;
  subtotalPaise: number;
  status: "new" | "accepted" | "served" | "paid" | "cancelled";
  prepMinutes: number | null;
  note: string;
  createdAt: string;
}

function DietBadgeClient({ diet }: { diet: DietType }) {
  const color = diet === "veg" ? "#15803D" : diet === "egg" ? "#B45309" : "#8E1230";
  const label = diet === "veg" ? "Veg" : diet === "egg" ? "Egg" : "Non-veg";
  return (
    <span className="inline-flex shrink-0" title={label}>
      <svg width="16" height="16" viewBox="0 0 16 16" role="img" aria-label={label}>
        <rect x="1" y="1" width="14" height="14" rx="2.5" fill="#FFFFFF" stroke={color} strokeWidth="1.5" />
        {diet === "veg" && <circle cx="8" cy="8" r="3.5" fill={color} />}
        {diet === "non-veg" && <polygon points="8,4 12.2,11.5 3.8,11.5" fill={color} />}
        {diet === "egg" && <polygon points="8,3.6 12.4,8 8,12.4 3.6,8" fill={color} />}
      </svg>
    </span>
  );
}

const ORDER_STATUS_LABEL: Record<TableOrderView["status"], string> = {
  new: "New · Waiting for counter",
  accepted: "Accepted · Kitchen preparing",
  served: "Served",
  paid: "Paid",
  cancelled: "Cancelled",
};

/**
 * Progressive-enhancement menu browser + optional QR table-session cart & live tracker.
 * View-only whenever no active table QR cookie is present; all items remain SSR-visible with JS off.
 */
export function MenuBrowser(props: {
  categories: PublicMenuCategoryView[];
  initialTableSession?: TableSessionBanner | null;
  initialOrders?: TableOrderView[];
}) {
  const [rawQuery, setRawQuery] = useState("");
  const [query, setQuery] = useState("");
  const [dietFilter, setDietFilter] = useState<"all" | DietType>("all");

  // Stage 2 QR ordering state (only active when tableSession exists)
  const [tableSession, setTableSession] = useState<TableSessionBanner | null>(
    props.initialTableSession ?? null,
  );
  const [orders, setOrders] = useState<TableOrderView[]>(props.initialOrders ?? []);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [guestPhone, setGuestPhone] = useState("");
  const [note, setNote] = useState("");
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderMsg, setOrderMsg] = useState<string | null>(null);
  const [orderErr, setOrderErr] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(rawQuery.trim().toLowerCase()), 300);
    return () => clearTimeout(timer);
  }, [rawQuery]);

  const pollMyOrders = useCallback(async () => {
    const res = await apiRequest<{
      session: { tableLabel: string; expiresAt: string } | null;
      orders: TableOrderView[];
    }>("/api/v1/orders/mine");
    if (res.ok) {
      setOrders(res.data.orders);
      if (!res.data.session) {
        setTableSession(null);
        setCart({});
        setDrawerOpen(false);
      } else {
        setTableSession({
          tableLabel: res.data.session.tableLabel,
          expiresAt: res.data.session.expiresAt,
        });
      }
    }
  }, []);

  useEffect(() => {
    if (!tableSession) return;
    const interval = setInterval(() => {
      void pollMyOrders();
    }, 6000);
    return () => clearInterval(interval);
  }, [tableSession, pollMyOrders]);

  const itemLookup = useMemo(() => {
    const map = new Map<string, PublicMenuCategoryView["items"][number]>();
    for (const cat of props.categories) {
      for (const item of cat.items) map.set(item.id, item);
    }
    return map;
  }, [props.categories]);

  const cartSummary = useMemo(() => {
    let count = 0;
    let totalPaise = 0;
    const lines: Array<{ id: string; name: string; qty: number; linePaise: number }> = [];
    for (const [id, qty] of Object.entries(cart)) {
      if (qty <= 0) continue;
      const item = itemLookup.get(id);
      if (!item) continue;
      const linePaise = (item.pricePaise ?? 0) * qty;
      count += qty;
      totalPaise += linePaise;
      lines.push({ id, name: item.name, qty, linePaise });
    }
    return { count, totalPaise, lines };
  }, [cart, itemLookup]);

  function adjustQty(itemId: string, delta: number) {
    setOrderErr(null);
    setOrderMsg(null);
    setCart((prev) => {
      const next = Math.max(0, Math.min(99, (prev[itemId] ?? 0) + delta));
      if (next === 0) {
        const rest = { ...prev };
        delete rest[itemId];
        return rest;
      }
      return { ...prev, [itemId]: next };
    });
  }

  async function submitOrder() {
    if (cartSummary.lines.length === 0) return;
    setOrderBusy(true);
    setOrderErr(null);
    setOrderMsg(null);
    const res = await apiRequest<{ order: TableOrderView }>("/api/v1/orders", {
      method: "POST",
      idempotencyKey: crypto.randomUUID(),
      body: {
        items: cartSummary.lines.map((l) => ({ itemId: l.id, qty: l.qty })),
        ...(guestPhone.trim() ? { customerPhone: guestPhone.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      },
    });
    setOrderBusy(false);
    if (!res.ok) {
      setOrderErr(res.error.message);
      return;
    }
    setCart({});
    setNote("");
    setDrawerOpen(false);
    setOrderMsg(`Order sent to counter for Table ${res.data.order.tableLabel}.`);
    await pollMyOrders();
  }

  async function cancelNewOrder(orderId: string) {
    setOrderErr(null);
    setOrderMsg(null);
    const res = await apiRequest<{ order: TableOrderView }>(`/api/v1/orders/${orderId}/cancel`, {
      method: "POST",
    });
    if (!res.ok) {
      setOrderErr(res.error.message);
      return;
    }
    setOrderMsg("Order cancelled.");
    await pollMyOrders();
  }

  const filtered = useMemo(() => {
    return props.categories
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => {
          if (dietFilter !== "all" && item.diet !== dietFilter) return false;
          if (!query) return true;
          return (
            item.name.toLowerCase().includes(query) ||
            item.description.toLowerCase().includes(query) ||
            cat.name.toLowerCase().includes(query)
          );
        }),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [props.categories, query, dietFilter]);

  return (
    <div className={tableSession && cartSummary.count > 0 ? "pb-24" : ""}>
      {/* Active QR Table Session & Live Order Tracker */}
      {tableSession && (
        <div className="mb-6 double-frame rounded-[16px] bg-[var(--color-surface)] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="chapter-label">Table session active</p>
              <p className="font-display text-lg font-semibold text-[var(--color-primary)]">
                Table {tableSession.tableLabel}
              </p>
            </div>
            <span className="rounded-full bg-[var(--color-accent)] px-3 py-1 text-xs font-semibold text-[var(--color-accent-contrast)]">
              Order at table
            </span>
          </div>

          {orderMsg && (
            <p className="rounded-lg border border-[#86EFAC] bg-[#DCFCE7] px-3 py-2 text-xs font-medium text-[#166534]">
              {orderMsg}
            </p>
          )}
          {orderErr && (
            <p className="rounded-lg border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#991B1B]">
              {orderErr}
            </p>
          )}

          {orders.length > 0 && (
            <div className="border-t border-[var(--color-border)] pt-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-muted)]">
                Orders placed in this session
              </p>
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--color-text)]">
                      {ORDER_STATUS_LABEL[ord.status]}
                      {ord.prepMinutes && ord.status === "accepted"
                        ? ` (~${ord.prepMinutes} min)`
                        : ""}
                    </p>
                    <p className="text-xs text-[var(--color-muted)] truncate">
                      {ord.items.map((i) => `${i.qty}× ${i.name}`).join(", ")} ·{" "}
                      {formatRupeesFromPaise(ord.subtotalPaise)}
                    </p>
                  </div>
                  {ord.status === "new" && (
                    <button
                      type="button"
                      onClick={() => cancelNewOrder(ord.id)}
                      className="press-control min-h-9 rounded-full border border-[#FCA5A5] bg-white px-3 text-xs font-semibold text-[#991B1B]"
                    >
                      Cancel order
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!tableSession && orders.length > 0 && (
        <div className="mb-6 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm text-[var(--color-muted)]">
          Your table session has closed after billing. Scan a table QR to place a new table order.
        </div>
      )}

      {/* Search & diet filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="menu-search" className="sr-only">
            Search menu dishes
          </label>
          <input
            id="menu-search"
            type="search"
            value={rawQuery}
            onChange={(e) => setRawQuery(e.target.value)}
            placeholder="Search dishes..."
            className="min-h-12 w-full rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-base text-[var(--color-text)] placeholder:text-[var(--color-muted)]"
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Dietary filter">
          {(["all", "veg", "egg", "non-veg"] as const).map((opt) => {
            const active = dietFilter === opt;
            const label =
              opt === "all" ? "All" : opt === "veg" ? "Veg" : opt === "egg" ? "Egg" : "Non-veg";
            return (
              <button
                key={opt}
                type="button"
                aria-pressed={active}
                onClick={() => setDietFilter(opt)}
                className={`press-control min-h-12 rounded-full border px-4 text-sm font-medium ${
                  active
                    ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-contrast)]"
                    : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sticky category jump chips */}
      {props.categories.length > 1 && (
        <nav
          aria-label="Menu categories"
          className="sticky top-14 z-20 -mx-4 mt-4 border-b border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2 sm:-mx-6 sm:px-6"
        >
          <div className="snap-row">
            {props.categories.map((cat) => (
              <a
                key={cat.id}
                href={`#cat-${cat.id}`}
                className="snap-item inline-flex min-h-10 items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-text)] hover:border-[var(--color-primary)]"
              >
                {cat.name}
              </a>
            ))}
          </div>
        </nav>
      )}

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="mt-10 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
          <p className="font-display text-xl font-semibold text-[var(--color-text)]">
            No matching dishes
          </p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Try another search word or clear your dietary filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setRawQuery("");
              setQuery("");
              setDietFilter("all");
            }}
            className="press-control mt-5 inline-flex min-h-12 items-center rounded-full bg-[var(--color-primary)] px-6 text-sm font-medium text-[var(--color-primary-contrast)]"
          >
            Show full menu
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-10">
          {filtered.map((cat) => (
            <section
              key={cat.id}
              id={`cat-${cat.id}`}
              aria-labelledby={`cat-heading-${cat.id}`}
              className="double-frame scroll-mt-32 menu-section-cv rounded-[16px] bg-[var(--color-surface)] p-5 sm:p-7"
            >
              <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                <h2
                  id={`cat-heading-${cat.id}`}
                  className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-primary)]"
                >
                  {cat.name}
                </h2>
                <span className="text-xs font-medium text-[var(--color-muted)] tabular-nums">
                  {cat.items.length} item{cat.items.length === 1 ? "" : "s"}
                </span>
              </div>
              <ul className="divide-y divide-[var(--color-border)]">
                {cat.items.map((item) => {
                  const qty = cart[item.id] ?? 0;
                  return (
                    <li key={item.id} id={`item-${item.id}`} className="scroll-mt-32 py-4 flex gap-4 items-start">
                      {item.imgSrc && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imgSrc}
                          srcSet={item.imgSrcSet ?? undefined}
                          sizes="88px"
                          alt={item.imgAlt}
                          width={88}
                          height={88}
                          loading="lazy"
                          className="h-18 w-18 sm:h-20 sm:w-20 rounded-full object-cover shrink-0 bg-[#faf6ef] border-2 border-[#e2e8f0] shadow-xs"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2 sm:items-baseline">
                          <div className="flex items-start gap-2 min-w-0">
                            <span className="mt-1 shrink-0">
                              <DietBadgeClient diet={item.diet} />
                            </span>
                            <h3 className="font-display text-xl sm:text-2xl uppercase text-[#991b1b] leading-tight">
                              {item.name}
                            </h3>
                          </div>
                          <span className="menu-leader" aria-hidden="true" />
                          <span className="tabular-nums text-base font-semibold text-[var(--color-primary)] shrink-0">
                            {item.priceFormatted}
                          </span>
                        </div>
                        {item.description && (
                          <p className="mt-1 text-sm text-[var(--color-muted)] leading-relaxed max-w-[65ch]">
                            {item.description}
                          </p>
                        )}

                        {tableSession && (
                          <div className="mt-2.5 flex items-center gap-2">
                            {qty === 0 ? (
                                <button
                                  type="button"
                                  onClick={() => adjustQty(item.id, 1)}
                                  aria-label={`Add ${item.name}`}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#cbd5e1] bg-white text-lg font-semibold text-[#0f172a] shadow-xs hover:border-[#991b1b] hover:text-[#991b1b] transition"
                                >
                                  +
                                </button>
                            ) : (
                              <div className="inline-flex items-center rounded-full border border-[var(--color-primary)] bg-[var(--color-bg)]">
                                <button
                                  type="button"
                                  aria-label={`Remove one ${item.name}`}
                                  onClick={() => adjustQty(item.id, -1)}
                                  className="min-h-10 min-w-10 px-3 text-base font-bold text-[var(--color-primary)]"
                                >
                                  &minus;
                                </button>
                                <span className="min-w-6 text-center text-sm font-bold tabular-nums text-[var(--color-text)]">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Add one more ${item.name}`}
                                  onClick={() => adjustQty(item.id, 1)}
                                  className="min-h-10 min-w-10 px-3 text-base font-bold text-[var(--color-primary)]"
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* Sticky QR Table Order Bar & Review Drawer */}
      {tableSession && cartSummary.count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-band-line)] bg-[var(--color-band-deep)] text-[var(--color-band-ink)] shadow-lg">
          <div className="mx-auto max-w-4xl px-4 py-3 sm:px-6">
            {drawerOpen ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-display text-lg font-semibold text-[var(--color-accent)]">
                    Table {tableSession.tableLabel} · Review Order
                  </p>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="min-h-9 rounded-full border border-white/25 px-3 text-xs text-[var(--color-band-ink)]"
                  >
                    Hide
                  </button>
                </div>
                <ul className="max-h-40 overflow-y-auto divide-y divide-white/10 text-sm">
                  {cartSummary.lines.map((l) => (
                    <li key={l.id} className="flex items-center justify-between py-1.5">
                      <span>
                        {l.qty} &times; {l.name}
                      </span>
                      <span className="tabular-nums font-semibold">
                        {formatRupeesFromPaise(l.linePaise)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="Mobile no. (optional, for rewards)"
                    className="min-h-11 rounded-lg border border-white/20 bg-white/10 px-3 text-sm text-white placeholder:text-white/60"
                  />
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Kitchen note (optional)"
                    className="min-h-11 rounded-lg border border-white/20 bg-white/10 px-3 text-sm text-white placeholder:text-white/60"
                  />
                </div>
                <button
                  type="button"
                  disabled={orderBusy}
                  onClick={submitOrder}
                  className="press-control min-h-12 w-full rounded-full bg-[var(--color-accent)] px-6 text-sm font-semibold text-[var(--color-accent-contrast)] disabled:opacity-60"
                >
                  {orderBusy
                    ? "Sending to counter…"
                    : `Place order (${cartSummary.count} items · ${formatRupeesFromPaise(cartSummary.totalPaise)})`}
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.14em] text-[var(--color-band-muted)]">
                    Table {tableSession.tableLabel}
                  </p>
                  <p className="text-sm font-semibold tabular-nums">
                    {cartSummary.count} item{cartSummary.count === 1 ? "" : "s"} ·{" "}
                    {formatRupeesFromPaise(cartSummary.totalPaise)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="press-control min-h-12 rounded-full bg-[var(--color-accent)] px-6 text-sm font-semibold text-[var(--color-accent-contrast)]"
                >
                  Review order &rarr;
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
