"use client";

import { useState } from "react";
import { apiRequest, formatDateTimeIst, formatRupeesFromPaise } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface OpenBillItem {
  id: string;
  number: number;
  tableLabel: string | null;
  status: "open" | "paid" | "voided";
  subtotalPaise: number;
  totalPaise: number;
  version: number;
  customerId: string | null;
  businessDate: string | null;
  createdAt: string;
  items: Array<{ itemId: string; name: string; unitPaise: number; qty: number }>;
}

export function StaffOpenBillsClient(props: { initialOpen: OpenBillItem[]; initialPaid: OpenBillItem[] }) {
  const [openBills, setOpenBills] = useState(props.initialOpen);
  const [paidBills, setPaidBills] = useState(props.initialPaid);
  const [tab, setTab] = useState<"open" | "paid">("open");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [attachPhone, setAttachPhone] = useState<Record<string, string>>({});
  const [attachName, setAttachName] = useState<Record<string, string>>({});

  async function refresh() {
    const [o, p] = await Promise.all([
      apiRequest<{ items: OpenBillItem[] }>("/api/v1/bills?status=open&limit=50"),
      apiRequest<{ items: OpenBillItem[] }>("/api/v1/bills?status=paid&limit=25"),
    ]);
    if (o.ok) setOpenBills(o.data.items);
    if (p.ok) setPaidBills(p.data.items);
  }

  async function markOpenPaid(bill: OpenBillItem) {
    setBusyId(bill.id);
    setError(null);
    setMessage(null);
    const res = await apiRequest<{ bill: OpenBillItem }>(`/api/v1/bills/${bill.id}/pay`, {
      method: "POST",
      idempotencyKey: crypto.randomUUID(),
      body: { version: bill.version },
    });
    setBusyId(null);
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    setMessage(`Bill #${bill.number} marked paid.`);
    await refresh();
  }

  async function attachCustomer(bill: OpenBillItem) {
    const phone = (attachPhone[bill.id] ?? "").trim();
    if (!phone) return;
    setBusyId(bill.id);
    setError(null);
    setMessage(null);
    const res = await apiRequest<{ stamped: boolean; temporaryPin?: string; waLink?: string }>(
      `/api/v1/bills/${bill.id}/customer`,
      {
        method: "POST",
        idempotencyKey: crypto.randomUUID(),
        body: { phone, name: (attachName[bill.id] ?? "").trim() },
      },
    );
    setBusyId(null);
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    setMessage(
      res.data.temporaryPin
        ? `Linked bill #${bill.number}. Temporary PIN (shown once): ${res.data.temporaryPin}`
        : `Linked customer to bill #${bill.number}${res.data.stamped ? " and added stamp." : "."}`,
    );
    await refresh();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Bills</h1>
        <button
          type="button"
          onClick={refresh}
          className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-4 text-sm font-medium"
        >
          Refresh
        </button>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("open")}
          className={`min-h-11 rounded-lg px-4 text-sm font-medium ${
            tab === "open" ? "bg-[#0F172A] text-white" : "border border-[#CBD5E1] bg-white"
          }`}
        >
          Open ({openBills.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("paid")}
          className={`min-h-11 rounded-lg px-4 text-sm font-medium ${
            tab === "paid" ? "bg-[#0F172A] text-white" : "border border-[#CBD5E1] bg-white"
          }`}
        >
          Recent paid ({paidBills.length})
        </button>
      </div>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} onRetry={refresh} />}
      {message && <StatusBanner tone="success" message={message} />}

      {tab === "open" ? (
        openBills.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#475569]">
            No open bills right now.
          </div>
        ) : (
          <div className="space-y-3">
            {openBills.map((b) => (
              <div key={b.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-base font-semibold">
                      Bill #{b.number} {b.tableLabel ? `· ${b.tableLabel}` : ""}
                    </p>
                    <p className="text-xs text-[#64748B]">{formatDateTimeIst(b.createdAt)}</p>
                  </div>
                  <p className="text-lg font-bold tabular-nums">{formatRupeesFromPaise(b.subtotalPaise)}</p>
                </div>
                <p className="text-sm text-[#334155]">
                  {b.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}
                </p>
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    disabled={busyId === b.id}
                    onClick={() => markOpenPaid(b)}
                    className="min-h-12 rounded-lg bg-[#0F172A] px-5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {busyId === b.id ? "Paying…" : "Mark paid"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : paidBills.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#475569]">
          No paid bills yet today.
        </div>
      ) : (
        <div className="space-y-3">
          {paidBills.map((b) => (
            <div key={b.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-base font-semibold">Bill #{b.number}</p>
                  <p className="text-xs text-[#64748B]">{b.businessDate ?? "—"}</p>
                </div>
                <p className="text-base font-bold tabular-nums">{formatRupeesFromPaise(b.totalPaise)}</p>
              </div>
              {!b.customerId && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F1F5F9]">
                  <input
                    type="tel"
                    inputMode="numeric"
                    placeholder="Phone to attach"
                    value={attachPhone[b.id] ?? ""}
                    onChange={(e) => setAttachPhone((p) => ({ ...p, [b.id]: e.target.value }))}
                    className="min-h-11 flex-1 rounded-lg border border-[#CBD5E1] px-2.5 text-sm"
                  />
                  <input
                    placeholder="Name"
                    value={attachName[b.id] ?? ""}
                    onChange={(e) => setAttachName((p) => ({ ...p, [b.id]: e.target.value }))}
                    className="min-h-11 flex-1 rounded-lg border border-[#CBD5E1] px-2.5 text-sm"
                  />
                  <button
                    type="button"
                    disabled={busyId === b.id}
                    onClick={() => attachCustomer(b)}
                    className="min-h-11 rounded-lg border border-[#0F172A] px-4 text-xs font-semibold text-[#0F172A]"
                  >
                    Attach once
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
