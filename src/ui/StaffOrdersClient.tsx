"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiRequest, formatDateTimeIst, formatRupeesFromPaise } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface StaffOrderRow {
  id: string;
  tableId: string;
  tableLabel: string;
  items: Array<{ itemId: string; name: string; unitPaise: number; qty: number }>;
  subtotalPaise: number;
  customerPhone: string | null;
  note: string;
  status: "new" | "accepted" | "served" | "paid" | "cancelled";
  prepMinutes: number | null;
  billId: string | null;
  flags: string[];
  createdAt: string;
  updatedAt: string;
}

const FLAG_INFO: Record<string, { label: string; tone: "warning" | "error" }> = {
  new_table: {
    label: "New table — confirm guest at table",
    tone: "warning",
  },
  second_phone: {
    label: "2nd phone scanned this table",
    tone: "warning",
  },
  already_paid_phone: {
    label: "Phone already paid recently",
    tone: "error",
  },
};

const STATUS_BADGE: Record<StaffOrderRow["status"], string> = {
  new: "bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]",
  accepted: "bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]",
  served: "bg-[#DCFCE7] text-[#166534] border-[#86EFAC]",
  paid: "bg-[#E2E8F0] text-[#334155] border-[#CBD5E1]",
  cancelled: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
};

export function StaffOrdersClient({ initialOrders }: { initialOrders: StaffOrderRow[] }) {
  const [orders, setOrders] = useState<StaffOrderRow[]>(initialOrders);
  const [filter, setFilter] = useState<"active" | "new" | "all">("active");
  const [prepDrafts, setPrepDrafts] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchOrders = useCallback(async (mode = filter) => {
    const res = await apiRequest<{ orders: StaffOrderRow[] }>(`/api/v1/orders?status=${mode}`);
    if (res.ok) {
      setOrders(res.data.orders);
    }
  }, [filter]);

  useEffect(() => {
    const timer = setInterval(() => {
      void fetchOrders(filter);
    }, 5000);
    return () => clearInterval(timer);
  }, [filter, fetchOrders]);

  async function act(
    order: StaffOrderRow,
    action: "accept" | "served" | "cancel" | "prep",
    prepMinutes?: number,
  ) {
    setBusyId(order.id);
    setError(null);
    setNotice(null);
    const body: { action?: string; prepMinutes?: number } = { action };
    const chosenPrep = prepMinutes ?? prepDrafts[order.id];
    if (chosenPrep !== undefined && (action === "accept" || action === "prep")) {
      body.prepMinutes = chosenPrep;
    }
    const res = await apiRequest<{
      order: StaffOrderRow;
      bill?: { id: string; number: number };
    }>(`/api/v1/orders/${order.id}`, {
      method: "PATCH",
      body,
    });
    setBusyId(null);
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    if (action === "accept" && res.data.bill) {
      setNotice(`Accepted ${order.tableLabel} order and added items to Bill #${res.data.bill.number}.`);
    } else if (action === "served") {
      setNotice(`Marked ${order.tableLabel} order as Served.`);
    } else if (action === "cancel") {
      setNotice(`Cancelled ${order.tableLabel} order.`);
    } else {
      setNotice(`Updated preparation time for ${order.tableLabel}.`);
    }
    await fetchOrders(filter);
  }

  const newCount = orders.filter((o) => o.status === "new").length;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">QR table orders</h1>
          <p className="text-xs text-[#64748B]">
            Auto-refreshes every 5s. Accepting adds items straight to that table&apos;s open bill.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["active", "Active"],
              ["new", `New${newCount > 0 ? ` (${newCount})` : ""}`],
              ["all", "All"],
            ] as const
          ).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setFilter(val);
                void fetchOrders(val);
              }}
              className={`min-h-10 rounded-lg px-3.5 text-xs font-semibold ${
                filter === val ? "bg-[#0F172A] text-white" : "border border-[#CBD5E1] bg-white"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
      {notice && <StatusBanner tone="success" message={notice} />}

      {orders.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center">
          <p className="text-base font-medium text-[#0F172A]">No QR orders here right now</p>
          <p className="mt-1 text-sm text-[#64748B]">
            When guests scan a table QR and submit dishes, they appear here immediately.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const isBusy = busyId === order.id;
            const prep = prepDrafts[order.id] ?? order.prepMinutes ?? 15;
            return (
              <article
                key={order.id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 min-w-16 items-center justify-center rounded-lg bg-[#340511] px-3 text-xl font-bold text-[#F2B705] tabular-nums">
                      {order.tableLabel}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${STATUS_BADGE[order.status]}`}
                        >
                          {order.status}
                        </span>
                        <span className="text-xs text-[#64748B] tabular-nums">
                          {formatDateTimeIst(order.createdAt)}
                        </span>
                        {order.prepMinutes && (
                          <span className="text-xs font-medium text-[#1E40AF]">
                            · Est. {order.prepMinutes} min
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-[#0F172A] tabular-nums">
                        {formatRupeesFromPaise(order.subtotalPaise)}
                        {order.customerPhone && (
                          <span className="ml-2 text-xs font-normal text-[#475569]">
                            · Guest: {order.customerPhone}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {order.billId && (
                    <Link
                      href="/staff/bills"
                      className="inline-flex min-h-9 items-center rounded-lg border border-[#CBD5E1] px-3 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                    >
                      Open bill &rarr;
                    </Link>
                  )}
                </div>

                {/* PRD §5 & DESIGN.md warning badges (icon + explicit text) */}
                {order.flags.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {order.flags.map((flag) => {
                      const info = FLAG_INFO[flag] ?? { label: flag, tone: "warning" as const };
                      return (
                        <div
                          key={flag}
                          role="status"
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                            info.tone === "error"
                              ? "border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]"
                              : "border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]"
                          }`}
                        >
                          <span aria-hidden="true">⚠</span>
                          <span>{info.label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <ul className="divide-y divide-[#F1F5F9] rounded-lg border border-[#E2E8F0] bg-[#FAF8F5] px-3 text-sm">
                  {order.items.map((item) => (
                    <li key={item.itemId} className="flex items-center justify-between py-2">
                      <span className="font-medium text-[#0F172A]">
                        {item.qty} &times; {item.name}
                      </span>
                      <span className="tabular-nums text-[#475569]">
                        {formatRupeesFromPaise(item.unitPaise * item.qty)}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.note && (
                  <p className="rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs text-[#78350F] border border-[#FDE68A]">
                    Guest note: {order.note}
                  </p>
                )}

                {(order.status === "new" || order.status === "accepted") && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-[#64748B] font-medium">Prep time:</span>
                      {[10, 15, 20, 30].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setPrepDrafts((d) => ({ ...d, [order.id]: mins }))}
                          className={`min-h-8 rounded border px-2 font-medium tabular-nums ${
                            prep === mins
                              ? "border-[#0F172A] bg-[#0F172A] text-white"
                              : "border-[#CBD5E1] bg-white text-[#334155]"
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                      {order.status === "accepted" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => act(order, "prep", prep)}
                          className="min-h-8 rounded border border-[#CBD5E1] px-2.5 font-medium"
                        >
                          Update ETA
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {order.status === "new" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => act(order, "accept", prep)}
                          className="min-h-11 rounded-lg bg-[#15803D] px-4 text-sm font-semibold text-white disabled:opacity-60"
                        >
                          Accept &amp; add to bill
                        </button>
                      )}
                      {order.status === "accepted" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => act(order, "served")}
                          className="min-h-11 rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white disabled:opacity-60"
                        >
                          Mark served
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => act(order, "cancel")}
                        className="min-h-11 rounded-lg border border-[#FECACA] px-3.5 text-sm font-medium text-[#991B1B] disabled:opacity-60"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
