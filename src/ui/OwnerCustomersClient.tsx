"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiRequest, formatDateTimeIst, formatRupeesFromPaise } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface OwnerCustomerRow {
  id: string;
  name: string;
  phone: string;
  hasLogin: boolean;
  paidCount: number;
  spendPaise: number;
  lastPaidAt: string | null;
  progress: { visitsCompleted: number; visitsRequired: number } | null;
}

export function OwnerCustomersClient(props: {
  initialItems: OwnerCustomerRow[];
  initialNextCursor: string | null;
}) {
  const [items, setItems] = useState(props.initialItems);
  const [nextCursor, setNextCursor] = useState(props.initialNextCursor);
  const [search, setSearch] = useState("");
  const [inactiveDays, setInactiveDays] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  async function fetchList(cursor?: string) {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ limit: "25" });
    if (search.trim()) params.set("search", search.trim());
    if (inactiveDays) params.set("inactiveDays", inactiveDays);
    if (cursor) params.set("cursor", cursor);

    const res = await apiRequest<{ items: OwnerCustomerRow[]; nextCursor: string | null }>(
      `/api/v1/customers?${params.toString()}`,
    );
    setLoading(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setItems((prev) => (cursor ? [...prev, ...res.data.items] : res.data.items));
    setNextCursor(res.data.nextCursor);
  }

  function onFilterSubmit(e: FormEvent) {
    e.preventDefault();
    void fetchList();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-semibold">Customers</h1>

      <form onSubmit={onFilterSubmit} className="flex flex-wrap gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or phone…"
          className="min-h-11 flex-1 min-w-44 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm"
        />
        <select
          value={inactiveDays}
          onChange={(e) => setInactiveDays(e.target.value)}
          className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm"
        >
          <option value="">All guests</option>
          <option value="14">Inactive 14+ days</option>
          <option value="30">Inactive 30+ days</option>
          <option value="60">Inactive 60+ days</option>
          <option value="90">Inactive 90+ days</option>
        </select>
        <button
          type="submit"
          disabled={loading}
          className="min-h-11 rounded-lg bg-[#0F172A] px-4 text-sm font-medium text-white"
        >
          Apply
        </button>
      </form>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}

      {items.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#475569]">
          No customers match this filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#475569]">
              <tr>
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Visits</th>
                <th className="px-4 py-3">Spend</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">Last visit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3">
                    <Link
                      href={`/owner/customers/${c.id}`}
                      className="font-medium text-[#0F172A] underline"
                    >
                      {c.name}
                    </Link>
                    <p className="text-xs text-[#64748B] tabular-nums">{c.phone}</p>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{c.paidCount}</td>
                  <td className="px-4 py-3 tabular-nums">{formatRupeesFromPaise(c.spendPaise)}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {c.progress ? `${c.progress.visitsCompleted}/${c.progress.visitsRequired}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569]">{formatDateTimeIst(c.lastPaidAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {nextCursor && (
        <button
          type="button"
          disabled={loading}
          onClick={() => fetchList(nextCursor)}
          className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-5 text-sm font-medium"
        >
          {loading ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}

export function OwnerCustomerActions(props: {
  customerId: string;
  hasLogin: boolean;
  locked: boolean;
}) {
  const [hasLogin, setHasLogin] = useState(props.hasLogin);
  const [locked, setLocked] = useState(props.locked);
  const [secret, setSecret] = useState<{ pin: string; waLink: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function issue(action: "create-login" | "reset-pin") {
    setError(null);
    setInfo(null);
    const res = await apiRequest<{ temporaryPin?: string; waLink?: string }>(
      `/api/v1/customers/${props.customerId}/${action}`,
      { method: "POST", idempotencyKey: crypto.randomUUID(), body: {} },
    );
    if (!res.ok) return setError(res.error.message);
    setHasLogin(true);
    if (res.data.temporaryPin && res.data.waLink) {
      setSecret({ pin: res.data.temporaryPin, waLink: res.data.waLink });
    } else {
      setInfo("Secret issued previously.");
    }
  }

  async function unlock() {
    setError(null);
    const res = await apiRequest(`/api/v1/customers/${props.customerId}/unlock`, {
      method: "POST",
      body: {},
    });
    if (!res.ok) return setError(res.error.message);
    setLocked(false);
    setInfo("Account unlocked.");
  }

  return (
    <div className="space-y-3">
      {error && <StatusBanner tone="error" message={error} />}
      {info && <StatusBanner tone="success" message={info} />}
      {secret && (
        <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] p-4 space-y-2">
          <p className="text-sm font-semibold text-[#14532D]">
            One-time PIN (valid 72h):{" "}
            <span className="font-mono text-lg tracking-widest">{secret.pin}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={secret.waLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center rounded-lg bg-[#15803D] px-4 text-xs font-semibold text-white"
            >
              Send on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(secret.pin)}
              className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-4 text-xs font-medium"
            >
              Copy PIN
            </button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {!hasLogin ? (
          <button
            type="button"
            onClick={() => issue("create-login")}
            className="min-h-11 rounded-lg bg-[#0F172A] px-4 text-sm font-medium text-white"
          >
            Create login
          </button>
        ) : (
          <button
            type="button"
            onClick={() => issue("reset-pin")}
            className="min-h-11 rounded-lg border border-[#0F172A] px-4 text-sm font-medium"
          >
            Reset PIN
          </button>
        )}
        {locked && (
          <button
            type="button"
            onClick={unlock}
            className="min-h-11 rounded-lg border border-[#B45309] px-4 text-sm font-medium text-[#92400E]"
          >
            Unlock account
          </button>
        )}
      </div>
    </div>
  );
}
