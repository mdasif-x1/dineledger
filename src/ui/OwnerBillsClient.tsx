"use client";

import { useState } from "react";
import { apiRequest, formatDateTimeIst, formatRupeesFromPaise } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface OwnerBillRow {
  id: string;
  number: number;
  status: "open" | "paid" | "voided";
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  businessDate: string | null;
  paidAt: string | null;
  voidReason: string | null;
  tableLabel: string | null;
  items: Array<{ name: string; qty: number }>;
}

export function OwnerBillsClient(props: { initialPaid: OwnerBillRow[]; initialVoided: OwnerBillRow[] }) {
  const [tab, setTab] = useState<"paid" | "voided">("paid");
  const [paid, setPaid] = useState(props.initialPaid);
  const [voided, setVoided] = useState(props.initialVoided);
  const [voidTarget, setVoidTarget] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function refresh() {
    const [p, v] = await Promise.all([
      apiRequest<{ items: OwnerBillRow[] }>("/api/v1/bills?status=paid&limit=50"),
      apiRequest<{ items: OwnerBillRow[] }>("/api/v1/bills?status=voided&limit=50"),
    ]);
    if (p.ok) setPaid(p.data.items);
    if (v.ok) setVoided(v.data.items);
  }

  async function submitVoid(bill: OwnerBillRow) {
    if (reason.trim().length < 3) {
      return setError({ message: "Please enter a clear void reason (at least 3 characters)." });
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    const res = await apiRequest<{ flags: string[] }>(`/api/v1/bills/${bill.id}/void`, {
      method: "POST",
      idempotencyKey: crypto.randomUUID(),
      body: { reason: reason.trim() },
    });
    setBusy(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setVoidTarget(null);
    setReason("");
    setInfo(
      res.data.flags.length > 0
        ? `Bill #${bill.number} voided. Flags: ${res.data.flags.join(", ")}`
        : `Bill #${bill.number} voided and loyalty counters updated.`,
    );
    await refresh();
  }

  const rows = tab === "paid" ? paid : voided;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Bills &amp; voids</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("paid")}
            className={`min-h-11 rounded-lg px-4 text-sm font-medium ${
              tab === "paid" ? "bg-[#0F172A] text-white" : "border border-[#CBD5E1] bg-white"
            }`}
          >
            Paid ({paid.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("voided")}
            className={`min-h-11 rounded-lg px-4 text-sm font-medium ${
              tab === "voided" ? "bg-[#0F172A] text-white" : "border border-[#CBD5E1] bg-white"
            }`}
          >
            Voided ({voided.length})
          </button>
        </div>
      </div>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
      {info && <StatusBanner tone="success" message={info} />}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#475569]">
          No {tab} bills found.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((b) => (
            <div key={b.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm">
                    Bill #{b.number} {b.tableLabel ? `· ${b.tableLabel}` : ""}
                  </p>
                  <p className="text-xs text-[#64748B]">{formatDateTimeIst(b.paidAt)}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-bold text-base">{formatRupeesFromPaise(b.totalPaise)}</p>
                  {b.discountPaise > 0 && (
                    <p className="text-xs text-[#15803D]">
                      −{formatRupeesFromPaise(b.discountPaise)} reward
                    </p>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#334155]">
                {b.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}
              </p>
              {b.status === "voided" && b.voidReason && (
                <p className="text-xs text-[#991B1B]">Void reason: {b.voidReason}</p>
              )}
              {b.status === "paid" && (
                <div className="pt-2 border-t border-[#F1F5F9]">
                  {voidTarget === b.id ? (
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Mandatory reason for void…"
                        className="min-h-11 flex-1 rounded-lg border border-[#CBD5E1] px-3 text-sm"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => submitVoid(b)}
                        className="min-h-11 rounded-lg bg-[#B91C1C] px-4 text-xs font-semibold text-white"
                      >
                        Confirm void
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVoidTarget(null);
                          setReason("");
                        }}
                        className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setVoidTarget(b.id)}
                      className="min-h-10 rounded-lg border border-[#FECACA] px-3 text-xs font-medium text-[#991B1B]"
                    >
                      Void bill
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
