"use client";

import { useEffect, useMemo, useState } from "react";
import { apiRequest, formatRupeesFromPaise } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface BillingCategory {
  id: string;
  name: string;
  items: Array<{
    id: string;
    name: string;
    pricePaise: number;
    diet: "veg" | "non-veg" | "egg";
  }>;
}

interface DraftState {
  tableLabel: string;
  cart: Record<string, number>;
  idempotencyKey: string;
}

interface LookupResult {
  id: string;
  name: string;
  hasLogin: boolean;
  progress: { visitsCompleted: number; visitsRequired: number } | null;
  usableRewards: Array<{ id: string; amountPaise: number; minBillPaise: number; daysLeft: number }>;
}

interface PaySuccessState {
  billNumber: number;
  totalPaise: number;
  discountPaise: number;
  stamped: boolean;
  stampSkipReason?: string;
  progress: { visitsCompleted: number; visitsRequired: number; daysLeft: number } | null;
  rewardUnlocked: { amountPaise: number; minBillPaise: number } | null;
  temporaryPin?: string;
  waLink?: string;
  secretAlreadyIssued?: boolean;
  customerNeedsLogin?: boolean;
}

const DRAFT_KEY_PREFIX = "dineledger_bill_draft_";

function makeKey(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function StaffBillingClient(props: {
  restaurantId: string;
  categories: BillingCategory[];
}) {
  const storageKey = `${DRAFT_KEY_PREFIX}${props.restaurantId}`;
  const [selectedCat, setSelectedCat] = useState<string>(props.categories[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [tableLabel, setTableLabel] = useState("");
  const [createIdemKey, setCreateIdemKey] = useState<string>(() => makeKey());
  const [draftStatus, setDraftStatus] = useState<"idle" | "saved" | "unsaved">("idle");
  const [sheetOpen, setSheetOpen] = useState(false);

  const [phone, setPhone] = useState("");
  const [custName, setCustName] = useState("");
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [selectedRewardId, setSelectedRewardId] = useState("");
  const [redeemCode, setRedeemCode] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [lastPaid, setLastPaid] = useState<PaySuccessState | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);

  // Hydrate saved draft asynchronously once after mount, avoiding synchronous setState in effect.
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<DraftState>;
        if (parsed.cart && typeof parsed.cart === "object") {
          setCart(parsed.cart);
          setTableLabel(typeof parsed.tableLabel === "string" ? parsed.tableLabel : "");
          if (typeof parsed.idempotencyKey === "string") setCreateIdemKey(parsed.idempotencyKey);
          setDraftStatus("saved");
        }
      } catch {
        setDraftStatus("unsaved");
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [storageKey]);

  function persistDraft(nextCart: Record<string, number>, nextTable: string, nextKey: string) {
    const hasItems = Object.values(nextCart).some((q) => q > 0) || nextTable.trim().length > 0;
    try {
      if (!hasItems) {
        localStorage.removeItem(storageKey);
        setDraftStatus("idle");
        return;
      }
      const payload: DraftState = { tableLabel: nextTable, cart: nextCart, idempotencyKey: nextKey };
      localStorage.setItem(storageKey, JSON.stringify(payload));
      setDraftStatus("saved");
    } catch {
      setDraftStatus("unsaved");
    }
  }

  // 300ms debounced search (TRD §10).
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim().toLowerCase()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const itemIndex = useMemo(() => {
    const map = new Map<string, BillingCategory["items"][number]>();
    for (const c of props.categories) {
      for (const item of c.items) map.set(item.id, item);
    }
    return map;
  }, [props.categories]);

  const visibleItems = useMemo(() => {
    if (debouncedSearch) {
      return props.categories.flatMap((c) =>
        c.items.filter((i) => i.name.toLowerCase().includes(debouncedSearch)),
      );
    }
    return props.categories.find((c) => c.id === selectedCat)?.items ?? [];
  }, [props.categories, selectedCat, debouncedSearch]);

  const cartLines = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => ({ item: itemIndex.get(itemId), qty }))
      .filter((l): l is { item: BillingCategory["items"][number]; qty: number } => Boolean(l.item));
  }, [cart, itemIndex]);

  const totalItems = cartLines.reduce((s, l) => s + l.qty, 0);
  const subtotalPaise = cartLines.reduce((s, l) => s + l.item.pricePaise * l.qty, 0);

  function bumpQty(itemId: string, delta: number) {
    setLastPaid(null);
    setError(null);
    const next = Math.max(0, Math.min(99, (cart[itemId] ?? 0) + delta));
    const copy = { ...cart };
    if (next === 0) delete copy[itemId];
    else copy[itemId] = next;
    setCart(copy);
    persistDraft(copy, tableLabel, createIdemKey);
  }

  function resetDraft() {
    setCart({});
    setTableLabel("");
    setPhone("");
    setCustName("");
    setLookup(null);
    setSelectedRewardId("");
    setRedeemCode("");
    setCreateIdemKey(makeKey());
    setSheetOpen(false);
    setCopiedPin(false);
    setDraftStatus("idle");
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  }

  async function lookupPhone() {
    if (phone.replace(/\D/g, "").length < 10) return;
    setError(null);
    const res = await apiRequest<{ customer: LookupResult | null }>("/api/v1/customers/lookup", {
      method: "POST",
      body: { phone },
    });
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    setLookup(res.data.customer);
    if (res.data.customer?.name && !custName) {
      setCustName(res.data.customer.name);
    }
  }

  async function saveOpenBill() {
    if (cartLines.length === 0) return;
    setBusy(true);
    setError(null);
    const res = await apiRequest<{ bill: { id: string; number: number } }>("/api/v1/bills", {
      method: "POST",
      idempotencyKey: createIdemKey,
      body: {
        items: cartLines.map((l) => ({ itemId: l.item.id, qty: l.qty })),
        ...(tableLabel.trim() ? { tableLabel: tableLabel.trim() } : {}),
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    resetDraft();
    setLastPaid({
      billNumber: res.data.bill.number,
      totalPaise: subtotalPaise,
      discountPaise: 0,
      stamped: false,
      progress: null,
      rewardUnlocked: null,
      stampSkipReason: "OPEN_SAVED",
    });
  }

  // Non-optimistic two-step create + mark paid (TRD §10: success ONLY after server confirms).
  async function markPaid() {
    if (cartLines.length === 0) return;
    setBusy(true);
    setError(null);
    setCopiedPin(false);

    const createRes = await apiRequest<{ bill: { id: string; number: number; version: number } }>(
      "/api/v1/bills",
      {
        method: "POST",
        idempotencyKey: createIdemKey,
        body: {
          items: cartLines.map((l) => ({ itemId: l.item.id, qty: l.qty })),
          ...(tableLabel.trim() ? { tableLabel: tableLabel.trim() } : {}),
        },
      },
    );
    if (!createRes.ok) {
      setBusy(false);
      setError({ message: createRes.error.message, requestId: createRes.error.requestId });
      return;
    }

    const payKey = makeKey();
    const cleanedPhone = phone.trim();
    const payRes = await apiRequest<{
      bill: { number: number; totalPaise: number; discountPaise: number };
      stamped: boolean;
      stampSkipReason?: string;
      progress: { visitsCompleted: number; visitsRequired: number; daysLeft: number } | null;
      rewardUnlocked: { amountPaise: number; minBillPaise: number } | null;
      temporaryPin?: string;
      waLink?: string;
      secretAlreadyIssued?: boolean;
      customerNeedsLogin?: boolean;
    }>(`/api/v1/bills/${createRes.data.bill.id}/pay`, {
      method: "POST",
      idempotencyKey: payKey,
      body: {
        version: createRes.data.bill.version,
        ...(cleanedPhone
          ? { customer: { phone: cleanedPhone, name: custName.trim() } }
          : {}),
        ...(selectedRewardId && redeemCode.trim().length === 6
          ? { rewardId: selectedRewardId, redeemCode: redeemCode.trim().toUpperCase() }
          : {}),
      },
    });
    setBusy(false);

    if (!payRes.ok) {
      setError({ message: payRes.error.message, requestId: payRes.error.requestId });
      return;
    }

    resetDraft();
    setLastPaid({
      billNumber: payRes.data.bill.number,
      totalPaise: payRes.data.bill.totalPaise,
      discountPaise: payRes.data.bill.discountPaise,
      stamped: payRes.data.stamped,
      stampSkipReason: payRes.data.stampSkipReason,
      progress: payRes.data.progress,
      rewardUnlocked: payRes.data.rewardUnlocked,
      temporaryPin: payRes.data.temporaryPin,
      waLink: payRes.data.waLink,
      secretAlreadyIssued: payRes.data.secretAlreadyIssued,
      customerNeedsLogin: payRes.data.customerNeedsLogin,
    });
  }

  return (
    <div className="mx-auto max-w-5xl pb-24 lg:pb-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">New bill</h1>
          <p className="text-xs text-[#475569]">
            Tap items to add. Totals are verified by the server before marking paid.
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            draftStatus === "unsaved"
              ? "bg-[#FEF2F2] text-[#991B1B]"
              : draftStatus === "saved"
                ? "bg-[#F0FDF4] text-[#166534]"
                : "bg-[#F1F5F9] text-[#475569]"
          }`}
        >
          {draftStatus === "saved"
            ? "Draft saved"
            : draftStatus === "unsaved"
              ? "Draft not saved"
              : "No active draft"}
        </span>
      </div>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}

      {lastPaid && (
        <section
          aria-label="Confirmation"
          className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-2 text-[#14532D]"
        >
          <p className="text-sm font-semibold">
            {lastPaid.stampSkipReason === "OPEN_SAVED"
              ? `Saved open bill #${lastPaid.billNumber}`
              : `Bill #${lastPaid.billNumber} marked paid · ${formatRupeesFromPaise(lastPaid.totalPaise)}`}
          </p>
          {lastPaid.discountPaise > 0 && (
            <p className="text-xs">Reward discount applied: {formatRupeesFromPaise(lastPaid.discountPaise)}</p>
          )}
          {lastPaid.stamped && lastPaid.progress && (
            <p className="text-xs">
              Stamp added: {lastPaid.progress.visitsCompleted}/{lastPaid.progress.visitsRequired} visits ({lastPaid.progress.daysLeft} days left)
            </p>
          )}
          {lastPaid.rewardUnlocked && (
            <p className="text-xs font-semibold">
              Reward unlocked: {formatRupeesFromPaise(lastPaid.rewardUnlocked.amountPaise)} (min bill{" "}
              {formatRupeesFromPaise(lastPaid.rewardUnlocked.minBillPaise)})
            </p>
          )}
          {lastPaid.stampSkipReason === "COOLDOWN" && (
            <p className="text-xs">Stamp skipped (1 stamp per 3 hours cooldown).</p>
          )}
          {lastPaid.stampSkipReason === "BELOW_MIN_BILL" && (
            <p className="text-xs">Stamp skipped (bill below minimum amount).</p>
          )}
          {lastPaid.temporaryPin && (
            <div className="mt-2 rounded-lg border border-[#86EFAC] bg-white p-3 text-[#0F172A] space-y-2">
              <p className="text-xs font-semibold">
                One-time temporary PIN (shown once, valid 72h):{" "}
                <span className="font-mono text-base tracking-widest">{lastPaid.temporaryPin}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {lastPaid.waLink && (
                  <a
                    href={lastPaid.waLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center rounded-lg bg-[#15803D] px-4 text-xs font-semibold text-white"
                  >
                    Send on WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(lastPaid.temporaryPin ?? "");
                      setCopiedPin(true);
                    } catch {
                      setCopiedPin(false);
                    }
                  }}
                  className="min-h-11 rounded-lg border border-[#CBD5E1] px-4 text-xs font-medium text-[#0F172A]"
                >
                  {copiedPin ? "Copied" : "Copy PIN"}
                </button>
              </div>
            </div>
          )}
          {lastPaid.customerNeedsLogin && (
            <p className="text-xs text-[#92400E]">
              Stamp saved. Login could not be created right now — use Lookup &rarr; Create login.
            </p>
          )}
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3 min-w-0">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search menu items…"
            aria-label="Search menu items"
            className="min-h-12 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-base"
          />

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {props.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSearch("");
                  setDebouncedSearch("");
                  setSelectedCat(cat.id);
                }}
                className={`min-h-11 shrink-0 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap ${
                  !debouncedSearch && selectedCat === cat.id
                    ? "bg-[#0F172A] text-white"
                    : "border border-[#CBD5E1] bg-white text-[#334155]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {visibleItems.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#475569]">
              No matching available items found.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {visibleItems.map((item) => {
                const qty = cart[item.id] ?? 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => bumpQty(item.id, 1)}
                    className={`relative flex min-h-24 flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                      qty > 0
                        ? "border-[#0F172A] bg-[#F1F5F9]"
                        : "border-[#E2E8F0] bg-white hover:border-[#94A3B8]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="text-sm font-medium text-[#0F172A] leading-snug line-clamp-2">
                        {item.name}
                      </span>
                      {qty > 0 && (
                        <span className="shrink-0 rounded-full bg-[#0F172A] px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
                          {qty}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <span className="text-sm font-semibold tabular-nums text-[#0F172A]">
                        {formatRupeesFromPaise(item.pricePaise)}
                      </span>
                      <span className="text-[11px] uppercase tracking-wide text-[#64748B]">
                        {item.diet}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop bill ticket / Mobile bottom sheet */}
        <aside
          className={`${
            sheetOpen
              ? "fixed inset-x-0 bottom-0 z-40 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-[#CBD5E1] bg-white p-4 shadow-xl"
              : "hidden"
          } lg:static lg:block lg:max-h-none lg:rounded-xl lg:border lg:border-[#E2E8F0] lg:bg-white lg:p-4 lg:shadow-none`}
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
            <h2 className="text-base font-semibold">Current bill ({totalItems})</h2>
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="min-h-10 rounded-lg border border-[#CBD5E1] px-3 text-xs font-medium lg:hidden"
            >
              Close
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {cartLines.length === 0 ? (
              <p className="text-sm text-[#64748B]">Tap menu items to start a bill.</p>
            ) : (
              cartLines.map(({ item, qty }) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[#0F172A]">{item.name}</p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {formatRupeesFromPaise(item.pricePaise)} each
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Remove one ${item.name}`}
                      onClick={() => bumpQty(item.id, -1)}
                      className="min-h-10 min-w-10 rounded-lg border border-[#CBD5E1] text-base font-semibold"
                    >
                      −
                    </button>
                    <span className="w-6 text-center font-medium tabular-nums">{qty}</span>
                    <button
                      type="button"
                      aria-label={`Add one ${item.name}`}
                      onClick={() => bumpQty(item.id, 1)}
                      className="min-h-10 min-w-10 rounded-lg border border-[#CBD5E1] text-base font-semibold"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-4 space-y-3 border-t border-[#E2E8F0] pt-3">
            <div>
              <label htmlFor="table-label" className="block text-xs font-medium text-[#475569]">
                Table / note (optional)
              </label>
              <input
                id="table-label"
                value={tableLabel}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setTableLabel(nextVal);
                  persistDraft(cart, nextVal, createIdemKey);
                }}
                placeholder="e.g. T4 or Takeaway"
                className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
              />
            </div>

            <div className="space-y-2 rounded-lg bg-[#F8FAFC] p-3 border border-[#E2E8F0]">
              <p className="text-xs font-medium text-[#0F172A]">Customer loyalty (optional)</p>
              <div className="flex gap-2">
                <input
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit phone"
                  className="min-h-11 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={lookupPhone}
                  className="min-h-11 shrink-0 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-medium"
                >
                  Check
                </button>
              </div>
              {phone.trim() && (
                <input
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Guest name"
                  className="min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm"
                />
              )}
              {lookup && (
                <div className="text-xs text-[#334155] space-y-1.5">
                  <p>
                    Found: <strong>{lookup.name}</strong>
                    {lookup.progress
                      ? ` · ${lookup.progress.visitsCompleted}/${lookup.progress.visitsRequired} visits`
                      : ""}
                  </p>
                  {lookup.usableRewards.length > 0 && (
                    <div className="space-y-1.5">
                      <select
                        value={selectedRewardId}
                        onChange={(e) => setSelectedRewardId(e.target.value)}
                        className="min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs"
                      >
                        <option value="">No reward applied</option>
                        {lookup.usableRewards.map((r) => (
                          <option key={r.id} value={r.id}>
                            {formatRupeesFromPaise(r.amountPaise)} off (min {formatRupeesFromPaise(r.minBillPaise)})
                          </option>
                        ))}
                      </select>
                      {selectedRewardId && (
                        <input
                          value={redeemCode}
                          onChange={(e) => setRedeemCode(e.target.value.toUpperCase().slice(0, 6))}
                          placeholder="6-char customer code"
                          className="min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 font-mono text-sm uppercase tracking-widest"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-baseline justify-between pt-1">
              <span className="text-sm text-[#475569]">Subtotal</span>
              <span className="text-xl font-bold tabular-nums text-[#0F172A]">
                {formatRupeesFromPaise(subtotalPaise)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy || cartLines.length === 0}
                onClick={saveOpenBill}
                className="min-h-12 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-medium text-[#0F172A] disabled:opacity-50"
              >
                Save open
              </button>
              <button
                type="button"
                disabled={busy || cartLines.length === 0}
                onClick={markPaid}
                className="min-h-12 rounded-lg bg-[#0F172A] px-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Processing…" : "Mark paid"}
              </button>
            </div>
            {cartLines.length > 0 && (
              <button
                type="button"
                onClick={resetDraft}
                className="min-h-10 w-full text-xs text-[#64748B] underline"
              >
                Clear draft
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Fixed mobile checkout bar (single bar, zero content overlap thanks to pb-24). */}
      {!sheetOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8F0] bg-white p-3 lg:hidden">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex min-h-12 w-full items-center justify-between rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white"
          >
            <span>{totalItems} item{totalItems === 1 ? "" : "s"} · View bill</span>
            <span className="tabular-nums">{formatRupeesFromPaise(subtotalPaise)}</span>
          </button>
        </div>
      )}
    </div>
  );
}
