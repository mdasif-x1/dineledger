"use client";

import { useState, type FormEvent } from "react";
import { apiRequest, formatDateTimeIst } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface AdminRestaurantRow {
  id: string;
  name: string;
  domains: string[];
  status: "active" | "suspended";
  isSampleDemo: boolean;
  plan: string;
  paidUntil: string;
  graceDays: number;
  billingState: string;
}

export function AdminConsoleClient({ initial }: { initial: AdminRestaurantRow[] }) {
  const [restaurants, setRestaurants] = useState(initial);
  const [filter, setFilter] = useState<"all" | "expiring" | "suspended">("all");
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [issuedOwnerPw, setIssuedOwnerPw] = useState<{ restaurant: string; password: string } | null>(null);

  // Create restaurant form
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [paidUntil, setPaidUntil] = useState(() =>
    new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
  );
  const [busy, setBusy] = useState(false);

  // Record payment inline state
  const [payTarget, setPayTarget] = useState<string | null>(null);
  const [payAmountRupees, setPayAmountRupees] = useState("1500");
  const [payUtr, setPayUtr] = useState("");
  const [payPeriodEnd, setPayPeriodEnd] = useState(() =>
    new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
  );

  // Edit domains / plan inline state
  const [editTarget, setEditTarget] = useState<string | null>(null);
  const [editDomains, setEditDomains] = useState("");
  const [editPlan, setEditPlan] = useState("standard");

  async function refresh(nextFilter = filter) {
    const res = await apiRequest<{ restaurants: AdminRestaurantRow[] }>(
      `/api/v1/admin/restaurants?filter=${nextFilter}`,
    );
    if (res.ok) setRestaurants(res.data.restaurants);
  }

  async function createRestaurant(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    setIssuedOwnerPw(null);
    const res = await apiRequest<{ temporaryPassword?: string; restaurant: AdminRestaurantRow }>(
      "/api/v1/admin/restaurants",
      {
        method: "POST",
        body: {
          name: name.trim(),
          domains: [domain.trim().toLowerCase()],
          paidUntil,
          ownerName: ownerName.trim(),
          ownerPhone: ownerPhone.trim(),
        },
      },
    );
    setBusy(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    if (res.data.temporaryPassword) {
      setIssuedOwnerPw({ restaurant: res.data.restaurant.name, password: res.data.temporaryPassword });
    }
    setName("");
    setDomain("");
    setOwnerName("");
    setOwnerPhone("");
    await refresh();
  }

  async function toggleSuspend(r: AdminRestaurantRow) {
    setError(null);
    setSuccess(null);
    const nextStatus = r.status === "suspended" ? "active" : "suspended";
    const res = await apiRequest(`/api/v1/admin/restaurants/${r.id}`, {
      method: "PATCH",
      body: { status: nextStatus },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setSuccess(
      nextStatus === "suspended"
        ? `Suspended ${r.name}.`
        : `Resumed ${r.name} and extended active loyalty deadlines.`,
    );
    await refresh();
  }

  async function submitPayment(r: AdminRestaurantRow) {
    setError(null);
    setSuccess(null);
    const res = await apiRequest(`/api/v1/admin/restaurants/${r.id}/payments`, {
      method: "POST",
      body: {
        amountPaise: Math.round(Number(payAmountRupees) * 100),
        utr: payUtr.trim(),
        paidOn: new Date().toISOString().slice(0, 10),
        periodEnd: payPeriodEnd,
      },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setPayTarget(null);
    setPayUtr("");
    setSuccess(`Recorded payment for ${r.name} until ${payPeriodEnd}.`);
    await refresh();
  }

  async function submitEditMeta(r: AdminRestaurantRow) {
    setError(null);
    setSuccess(null);
    const domains = editDomains
      .split(",")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    if (domains.length === 0) return setError({ message: "At least one domain is required." });
    const res = await apiRequest(`/api/v1/admin/restaurants/${r.id}`, {
      method: "PATCH",
      body: { domains, plan: editPlan.trim() || "standard" },
    });
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setEditTarget(null);
    setSuccess(`Updated domains and plan for ${r.name}.`);
    await refresh();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Restaurants</h1>
        <div className="flex gap-1.5">
          {(["all", "expiring", "suspended"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFilter(f);
                void refresh(f);
              }}
              className={`min-h-10 rounded-lg px-3.5 text-xs font-medium capitalize ${
                filter === f ? "bg-[#0F172A] text-white" : "border border-[#CBD5E1] bg-white"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
      {success && <StatusBanner tone="success" message={success} />}
      {issuedOwnerPw && (
        <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] p-4 space-y-2 text-[#14532D]">
          <p className="text-sm font-semibold">
            One-time owner password for {issuedOwnerPw.restaurant} (shown once, valid 72h):
          </p>
          <p className="font-mono text-lg bg-white rounded border border-[#86EFAC] px-3 py-1.5 inline-block">
            {issuedOwnerPw.password}
          </p>
        </div>
      )}

      {/* Dense restaurant table */}
      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
            <tr>
              <th className="px-4 py-3">Restaurant</th>
              <th className="px-4 py-3">Domains</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Paid until</th>
              <th className="px-4 py-3">State</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {restaurants.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-medium">
                  {r.name}
                  {r.isSampleDemo && <span className="ml-1 text-[#64748B]">(demo)</span>}
                </td>
                <td className="px-4 py-3 font-mono">{r.domains.join(", ")}</td>
                <td className="px-4 py-3">{r.plan}</td>
                <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                  {formatDateTimeIst(r.paidUntil)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${
                      r.status === "suspended"
                        ? "bg-[#FEE2E2] text-[#991B1B]"
                        : r.billingState === "grace"
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : "bg-[#DCFCE7] text-[#166534]"
                    }`}
                  >
                    {r.billingState}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (editTarget === r.id) {
                        setEditTarget(null);
                      } else {
                        setEditTarget(r.id);
                        setEditDomains(r.domains.join(", "));
                        setEditPlan(r.plan);
                      }
                    }}
                    className="min-h-9 rounded border border-[#CBD5E1] px-2.5 font-medium"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayTarget(payTarget === r.id ? null : r.id)}
                    className="min-h-9 rounded border border-[#CBD5E1] px-2.5 font-medium"
                  >
                    Record UPI
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSuspend(r)}
                    className={`min-h-9 rounded px-2.5 font-medium ${
                      r.status === "suspended"
                        ? "bg-[#15803D] text-white"
                        : "border border-[#FECACA] text-[#991B1B]"
                    }`}
                  >
                    {r.status === "suspended" ? "Resume" : "Suspend"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editTarget && (
        <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 space-y-3">
          <h2 className="text-sm font-semibold">Edit restaurant domains &amp; plan</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={editDomains}
              onChange={(e) => setEditDomains(e.target.value)}
              placeholder="Comma-separated domains (no port)"
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm font-mono"
            />
            <input
              value={editPlan}
              onChange={(e) => setEditPlan(e.target.value)}
              placeholder="Plan (e.g. standard)"
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const target = restaurants.find((x) => x.id === editTarget);
                if (target) void submitEditMeta(target);
              }}
              className="min-h-11 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white"
            >
              Save changes
            </button>
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-4 text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {payTarget && (
        <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 space-y-3">
          <h2 className="text-sm font-semibold">Record confirmed bank UPI payment</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              type="number"
              value={payAmountRupees}
              onChange={(e) => setPayAmountRupees(e.target.value)}
              placeholder="Amount ₹"
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
            <input
              value={payUtr}
              onChange={(e) => setPayUtr(e.target.value)}
              placeholder="Unique bank UTR"
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm font-mono"
            />
            <input
              type="date"
              value={payPeriodEnd}
              onChange={(e) => setPayPeriodEnd(e.target.value)}
              className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const target = restaurants.find((x) => x.id === payTarget);
              if (target) void submitPayment(target);
            }}
            className="min-h-11 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white"
          >
            Save payment
          </button>
        </div>
      )}

      {/* Create restaurant + first owner */}
      <form onSubmit={createRestaurant} className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold">Onboard new restaurant</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Restaurant name"
            className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm"
          />
          <input
            required
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="domain.com (no port)"
            className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm font-mono"
          />
          <input
            type="date"
            required
            value={paidUntil}
            onChange={(e) => setPaidUntil(e.target.value)}
            className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm"
          />
          <input
            required
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Owner full name"
            className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm"
          />
          <input
            required
            type="tel"
            inputMode="numeric"
            value={ownerPhone}
            onChange={(e) => setOwnerPhone(e.target.value)}
            placeholder="Owner 10-digit mobile"
            className="min-h-11 rounded-lg border border-[#CBD5E1] px-3 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-lg bg-[#0F172A] px-5 text-sm font-semibold text-white"
          >
            {busy ? "Creating…" : "Create restaurant"}
          </button>
        </div>
      </form>
    </div>
  );
}
