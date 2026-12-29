"use client";

import { useState, type FormEvent } from "react";
import { apiRequest, formatRupeesFromPaise } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface CampaignFormData {
  version?: number;
  active: boolean;
  visitsRequired: number;
  cycleDays: number;
  rateBps: number;
  capPaise: number;
  floorPaise: number;
  rewardValidDays: number;
  minBillPaise: number;
  minRedeemMultiplier: number;
}

export function OwnerRewardsClient({ initial }: { initial: CampaignFormData }) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const sampleSpendPaise = form.visitsRequired * 60_000;
  const rawRupees = Math.floor((sampleSpendPaise * form.rateBps) / 1_000_000);
  const previewPaise = Math.min(
    form.capPaise,
    Math.max(form.floorPaise > 0 ? form.floorPaise : 0, rawRupees * 100),
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    const res = await apiRequest<{ campaign: { version: number } | null }>("/api/v1/settings/campaign", {
      method: "PUT",
      body: {
        active: form.active,
        visitsRequired: form.visitsRequired,
        cycleDays: form.cycleDays,
        rateBps: form.rateBps,
        capPaise: form.capPaise,
        floorPaise: form.floorPaise,
        rewardValidDays: form.rewardValidDays,
        minBillPaise: form.minBillPaise,
        minRedeemMultiplier: form.minRedeemMultiplier,
      },
    });
    setSaving(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    setForm((f) => ({ ...f, version: res.data.campaign?.version }));
    setSuccess(
      res.data.campaign
        ? `Saved campaign version v${res.data.campaign.version}. Applies to new cycles only.`
        : "Loyalty programme paused for new cycles. Existing cycles continue.",
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Rewards settings</h1>
        <p className="text-sm text-[#475569]">
          {form.version ? `Active programme v${form.version}. ` : ""}
          Changes apply strictly to new visit cycles — active cycles keep their starting rules.
        </p>
      </div>

      {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
      {success && <StatusBanner tone="success" message={success} />}

      <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-5">
        <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />
          Accept new loyalty cycles
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="font-medium">Visits required (2–30)</span>
            <input
              type="number"
              min={2}
              max={30}
              value={form.visitsRequired}
              onChange={(e) => setForm({ ...form, visitsRequired: Number(e.target.value) })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 tabular-nums"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Cycle length (days, 1–365)</span>
            <input
              type="number"
              min={1}
              max={365}
              value={form.cycleDays}
              onChange={(e) => setForm({ ...form, cycleDays: Number(e.target.value) })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 tabular-nums"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Reward rate (%, 0–20)</span>
            <input
              type="number"
              min={0}
              max={20}
              step="0.5"
              value={form.rateBps / 100}
              onChange={(e) => setForm({ ...form, rateBps: Math.round(Number(e.target.value) * 100) })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 tabular-nums"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Reward cap (₹)</span>
            <input
              type="number"
              min={0}
              value={form.capPaise / 100}
              onChange={(e) => setForm({ ...form, capPaise: Math.round(Number(e.target.value) * 100) })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 tabular-nums"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Reward floor (₹, 0 = off)</span>
            <input
              type="number"
              min={0}
              value={form.floorPaise / 100}
              onChange={(e) => setForm({ ...form, floorPaise: Math.round(Number(e.target.value) * 100) })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 tabular-nums"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Reward validity (days)</span>
            <input
              type="number"
              min={1}
              max={365}
              value={form.rewardValidDays}
              onChange={(e) => setForm({ ...form, rewardValidDays: Number(e.target.value) })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 tabular-nums"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Minimum bill for stamp (₹)</span>
            <input
              type="number"
              min={0}
              value={form.minBillPaise / 100}
              onChange={(e) => setForm({ ...form, minBillPaise: Math.round(Number(e.target.value) * 100) })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 tabular-nums"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Min redemption multiplier (×)</span>
            <input
              type="number"
              min={1}
              max={10}
              value={form.minRedeemMultiplier}
              onChange={(e) => setForm({ ...form, minRedeemMultiplier: Number(e.target.value) })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[#CBD5E1] px-3 tabular-nums"
            />
          </label>
        </div>

        <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs text-[#334155]">
          Example: {form.visitsRequired} visits × ₹600 = {formatRupeesFromPaise(sampleSpendPaise)} spend &rarr;{" "}
          <strong>{formatRupeesFromPaise(previewPaise)}</strong> reward (min redemption bill{" "}
          {formatRupeesFromPaise(previewPaise * form.minRedeemMultiplier)}).
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-12 rounded-lg bg-[#0F172A] px-6 text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save programme rules"}
        </button>
      </form>
    </div>
  );
}
