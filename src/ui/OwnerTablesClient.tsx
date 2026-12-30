"use client";

import { useState, type FormEvent } from "react";
import { renderQrSvgPath } from "@/lib/qrSvg";
import { apiRequest } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface OwnerTableRow {
  id: string;
  label: string;
  active: boolean;
  createdAt: string;
}

export function OwnerTablesClient(props: {
  restaurantName: string;
  primaryOrigin: string;
  initialTables: OwnerTableRow[];
}) {
  const [tables, setTables] = useState<OwnerTableRow[]>(props.initialTables);
  const [newLabel, setNewLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeQr, setActiveQr] = useState<{ label: string; qrPath: string; fullUrl: string } | null>(
    null,
  );

  async function refresh() {
    const res = await apiRequest<{ tables: OwnerTableRow[] }>("/api/v1/tables");
    if (res.ok) setTables(res.data.tables);
  }

  async function createTable(e: FormEvent) {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    const res = await apiRequest<{ table: OwnerTableRow; qrToken: string; qrPath: string }>(
      "/api/v1/tables",
      {
        method: "POST",
        body: { label: newLabel.trim() },
      },
    );
    setBusy(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${res.data.qrPath}`
        : `${props.primaryOrigin}${res.data.qrPath}`;
    setActiveQr({ label: res.data.table.label, qrPath: res.data.qrPath, fullUrl });
    setNewLabel("");
    setSuccess(`Created table "${res.data.table.label}" with fresh QR link.`);
    await refresh();
  }

  async function toggleActive(t: OwnerTableRow) {
    setError(null);
    const res = await apiRequest(`/api/v1/tables/${t.id}`, {
      method: "PATCH",
      body: { active: !t.active },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setTables((prev) => prev.map((x) => (x.id === t.id ? { ...x, active: !x.active } : x)));
  }

  async function rotateQr(t: OwnerTableRow) {
    setError(null);
    setSuccess(null);
    const res = await apiRequest<{ table: OwnerTableRow; qrToken?: string; qrPath?: string }>(
      `/api/v1/tables/${t.id}`,
      {
        method: "PATCH",
        body: { rotateQr: true },
      },
    );
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    if (res.data.qrPath) {
      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${res.data.qrPath}`
          : `${props.primaryOrigin}${res.data.qrPath}`;
      setActiveQr({ label: res.data.table.label, qrPath: res.data.qrPath, fullUrl });
      setSuccess(`Rotated QR code for "${t.label}". Previous printed QR is now disabled.`);
    }
  }

  const qrSvg = activeQr ? renderQrSvgPath(activeQr.fullUrl) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Tables &amp; QR ordering</h1>
        <p className="mt-1 text-sm text-[#475569]">
          Each table gets a unique QR URL (<code className="text-xs">/t/token</code>). Scanning starts a 2-hour session and closes automatically when the table&apos;s bill is paid.
        </p>
      </div>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
      {success && <StatusBanner tone="success" message={success} />}

      <form onSubmit={createTable} className="flex flex-wrap gap-2 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <input
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="New table label (e.g. T1, Table 4, Patio 2)"
          className="min-h-11 flex-1 min-w-52 rounded-lg border border-[#CBD5E1] px-3 text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 rounded-lg bg-[#0F172A] px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Creating…" : "Create table & QR"}
        </button>
      </form>

      {activeQr && qrSvg && (
        <section className="rounded-xl border-2 border-[#B88B2C] bg-[#FAF4E8] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-lg">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8E1230]">
                Printable QR Tent Card
              </p>
              <h2 className="text-2xl font-bold text-[#1F1714]">
                {props.restaurantName} · {activeQr.label}
              </h2>
              <p className="text-xs text-[#6B5A4E]">
                Token URL shown once on creation/rotation (only SHA-256 hash is stored in DB). Print or save before closing.
              </p>
              <p className="break-all rounded-lg border border-[#E2D6BE] bg-white px-3 py-2 font-mono text-xs text-[#0F172A]">
                {activeQr.fullUrl}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href={activeQr.qrPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center rounded-lg bg-[#4F091B] px-4 text-xs font-semibold text-[#FAF4E8]"
                >
                  Open test QR scan &rarr;
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-10 rounded-lg border border-[#CBD5E1] bg-white px-4 text-xs font-medium text-[#0F172A]"
                >
                  Print card
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2D6BE] bg-white p-3 shrink-0">
              <svg
                width={176}
                height={176}
                viewBox={qrSvg.viewBox}
                role="img"
                aria-label={`QR code for ${activeQr.label}`}
              >
                <rect width="100%" height="100%" fill="#FFFFFF" />
                <path d={qrSvg.path} fill="#1F1714" />
              </svg>
            </div>
          </div>
        </section>
      )}

      <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white">
        {tables.length === 0 ? (
          <p className="p-6 text-sm text-[#64748B]">No tables created yet. Add Table T1 above.</p>
        ) : (
          tables.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-base font-semibold text-[#0F172A]">{t.label}</p>
                <p className="text-xs text-[#64748B]">
                  Status: {t.active ? "Active (QR scans accepted)" : "Paused"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => rotateQr(t)}
                  className="min-h-10 rounded-lg border border-[#CBD5E1] px-3 text-xs font-medium text-[#0F172A]"
                >
                  Rotate QR
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(t)}
                  className={`min-h-10 rounded-lg px-3 text-xs font-semibold ${
                    t.active ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#F1F5F9] text-[#475569]"
                  }`}
                >
                  {t.active ? "Active" : "Paused"}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
