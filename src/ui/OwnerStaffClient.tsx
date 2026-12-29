"use client";

import { useState, type FormEvent } from "react";
import { apiRequest } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface StaffRow {
  id: string;
  name: string;
  phone: string;
  role: string;
  active: boolean;
}

export function OwnerStaffClient({ initial }: { initial: StaffRow[] }) {
  const [staff, setStaff] = useState(initial);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [issued, setIssued] = useState<{ name: string; password: string } | null>(null);

  async function refresh() {
    const res = await apiRequest<{ staff: StaffRow[] }>("/api/v1/staff");
    if (res.ok) setStaff(res.data.staff);
  }

  async function addStaff(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setIssued(null);
    const res = await apiRequest<{ temporaryPassword?: string; staff?: StaffRow }>("/api/v1/staff", {
      method: "POST",
      body: { name: name.trim(), phone: phone.trim() },
    });
    setBusy(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    if (res.data.temporaryPassword) {
      setIssued({ name: name.trim(), password: res.data.temporaryPassword });
    }
    setName("");
    setPhone("");
    await refresh();
  }

  async function toggleActive(row: StaffRow) {
    setError(null);
    const res = await apiRequest(`/api/v1/staff/${row.id}`, {
      method: "PATCH",
      body: { active: !row.active },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    await refresh();
  }

  async function resetPw(row: StaffRow) {
    setError(null);
    const res = await apiRequest<{ temporaryPassword?: string }>(
      `/api/v1/staff/${row.id}/reset-password`,
      { method: "POST", idempotencyKey: crypto.randomUUID(), body: {} },
    );
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    if (res.data.temporaryPassword) {
      setIssued({ name: row.name, password: res.data.temporaryPassword });
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Staff accounts</h1>
      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
      {issued && (
        <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] p-4 space-y-2 text-[#14532D]">
          <p className="text-sm font-semibold">
            One-time password for {issued.name} (valid 72h, shown once):
          </p>
          <p className="font-mono text-lg bg-white rounded px-3 py-1.5 inline-block border border-[#86EFAC]">
            {issued.password}
          </p>
          <div>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(issued.password)}
              className="min-h-10 rounded-lg border border-[#CBD5E1] bg-white px-4 text-xs font-medium text-[#0F172A]"
            >
              Copy password
            </button>
          </div>
        </div>
      )}

      <form onSubmit={addStaff} className="flex flex-wrap gap-2 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Staff name"
          className="min-h-11 flex-1 min-w-36 rounded-lg border border-[#CBD5E1] px-3 text-sm"
        />
        <input
          required
          type="tel"
          inputMode="numeric"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="10-digit mobile"
          className="min-h-11 flex-1 min-w-36 rounded-lg border border-[#CBD5E1] px-3 text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white"
        >
          Add staff
        </button>
      </form>

      <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white">
        {staff.map((row) => (
          <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div>
              <p className="font-medium text-sm">
                {row.name}{" "}
                <span className="text-xs uppercase text-[#64748B]">· {row.role}</span>
              </p>
              <p className="text-xs text-[#64748B] tabular-nums">{row.phone}</p>
            </div>
            {row.role !== "owner" && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => resetPw(row)}
                  className="min-h-10 rounded-lg border border-[#CBD5E1] px-3 text-xs font-medium"
                >
                  Reset password
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(row)}
                  className={`min-h-10 rounded-lg px-3 text-xs font-semibold ${
                    row.active ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#DCFCE7] text-[#166534]"
                  }`}
                >
                  {row.active ? "Deactivate" : "Reactivate"}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
