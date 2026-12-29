"use client";

import { useState, type FormEvent } from "react";
import { apiRequest, formatRupeesFromPaise } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

interface CounterCustomer {
  id: string;
  name: string;
  hasLogin: boolean;
  locked: boolean;
  paidCount: number;
  progress: { visitsCompleted: number; visitsRequired: number; daysLeft: number } | null;
  usableRewards: Array<{ id: string; amountPaise: number; minBillPaise: number; daysLeft: number }>;
}

export function StaffLookupClient() {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [customer, setCustomer] = useState<CounterCustomer | null | undefined>(undefined);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [issuedSecret, setIssuedSecret] = useState<{ pin: string; waLink: string } | null>(null);

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);
    setIssuedSecret(null);
    const res = await apiRequest<{ customer: CounterCustomer | null }>("/api/v1/customers/lookup", {
      method: "POST",
      body: { phone },
    });
    setLoading(false);
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    setCustomer(res.data.customer);
  }

  async function createLogin(id: string) {
    setError(null);
    const res = await apiRequest<{ temporaryPin?: string; waLink?: string; secretAlreadyIssued?: boolean }>(
      `/api/v1/customers/${id}/create-login`,
      { method: "POST", idempotencyKey: crypto.randomUUID(), body: {} },
    );
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    if (res.data.temporaryPin && res.data.waLink) {
      setIssuedSecret({ pin: res.data.temporaryPin, waLink: res.data.waLink });
    } else {
      setInfo("Login was already created earlier.");
    }
    setCustomer((prev) => (prev ? { ...prev, hasLogin: true } : prev));
  }

  async function unlock(id: string) {
    setError(null);
    const res = await apiRequest(`/api/v1/customers/${id}/unlock`, { method: "POST", body: {} });
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    setInfo("Customer account unlocked.");
    setCustomer((prev) => (prev ? { ...prev, locked: false } : prev));
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">Customer lookup</h1>
      <p className="text-sm text-[#475569]">
        Enter the guest&apos;s full 10-digit mobile number to view visit progress and usable rewards.
      </p>

      <form onSubmit={onSearch} className="flex gap-2">
        <input
          type="tel"
          inputMode="numeric"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="10-digit mobile number"
          className="min-h-12 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-base"
        />
        <button
          type="submit"
          disabled={loading}
          className="min-h-12 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white disabled:opacity-60"
        >
          {loading ? "Searching…" : "Lookup"}
        </button>
      </form>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
      {info && <StatusBanner tone="success" message={info} />}

      {issuedSecret && (
        <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] p-4 space-y-2">
          <p className="text-sm font-semibold text-[#14532D]">
            Temporary PIN (shown once, valid 72h):{" "}
            <span className="font-mono text-lg tracking-widest">{issuedSecret.pin}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={issuedSecret.waLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center rounded-lg bg-[#15803D] px-4 text-xs font-semibold text-white"
            >
              Send on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(issuedSecret.pin)}
              className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-4 text-xs font-medium"
            >
              Copy PIN
            </button>
          </div>
        </div>
      )}

      {customer === null && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 text-sm text-[#475569]">
          No customer found with that mobile number.
        </div>
      )}

      {customer && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{customer.name}</h2>
              <p className="text-xs text-[#64748B]">{customer.paidCount} paid visits</p>
            </div>
            {customer.locked && (
              <span className="rounded-full bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#991B1B]">
                Locked
              </span>
            )}
          </div>

          {customer.progress ? (
            <p className="text-sm text-[#0F172A]">
              Active cycle:{" "}
              <strong>
                {customer.progress.visitsCompleted}/{customer.progress.visitsRequired} visits
              </strong>{" "}
              ({customer.progress.daysLeft} days left)
            </p>
          ) : (
            <p className="text-sm text-[#64748B]">No active visit cycle.</p>
          )}

          <div>
            <p className="text-xs font-medium text-[#475569]">Usable rewards</p>
            {customer.usableRewards.length === 0 ? (
              <p className="mt-1 text-sm text-[#64748B]">None available right now.</p>
            ) : (
              <ul className="mt-1 space-y-1.5">
                {customer.usableRewards.map((r) => (
                  <li key={r.id} className="rounded-lg bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums">
                    <strong>{formatRupeesFromPaise(r.amountPaise)} off</strong> · min bill{" "}
                    {formatRupeesFromPaise(r.minBillPaise)} ({r.daysLeft}d left)
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F1F5F9]">
            {!customer.hasLogin && (
              <button
                type="button"
                onClick={() => createLogin(customer.id)}
                className="min-h-11 rounded-lg bg-[#0F172A] px-4 text-sm font-medium text-white"
              >
                Create login
              </button>
            )}
            {customer.locked && (
              <button
                type="button"
                onClick={() => unlock(customer.id)}
                className="min-h-11 rounded-lg border border-[#0F172A] px-4 text-sm font-medium text-[#0F172A]"
              >
                Unlock account
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
