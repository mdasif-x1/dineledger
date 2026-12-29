"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest, formatDateTimeIst, formatRupeesFromPaise } from "./apiClient";

export interface RewardsDashboardData {
  customer: {
    name: string;
    paidCount: number;
    redeemCode: string;
  };
  campaignActive: boolean;
  progress: {
    visitsCompleted: number;
    visitsRequired: number;
    spendPaise: number;
    daysLeft: number;
  } | null;
  usableRewards: Array<{
    id: string;
    amountPaise: number;
    minBillPaise: number;
    expiresAt: string;
    daysLeft: number;
  }>;
  history: Array<{
    id: string;
    number: number;
    businessDate: string | null;
    paidAt: string | null;
    subtotalPaise: number;
    discountPaise: number;
    totalPaise: number;
    items: Array<{ name: string; qty: number }>;
  }>;
}

export function CustomerRewardsClient({ initial }: { initial: RewardsDashboardData }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function logout() {
    setSigningOut(true);
    await apiRequest("/api/v1/auth/logout", { method: "POST" });
    router.push("/rewards/login");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-[var(--color-muted)]">Welcome back</p>
          <h1 className="font-display text-[clamp(28px,6vw,40px)] font-semibold text-[var(--color-primary)] leading-tight">
            {initial.customer.name}
          </h1>
        </div>
        <button
          type="button"
          onClick={logout}
          disabled={signingOut}
          className="min-h-11 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-text)]"
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>

      {/* Unlocked rewards + rotating 6-character redeem code */}
      {initial.usableRewards.length > 0 && (
        <section
          aria-label="Unlocked rewards"
          className="hero-band double-frame-dark rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">Ready to use</h2>
            <span className="rounded-full bg-[var(--color-accent)] px-3 py-1 text-xs font-semibold text-[var(--color-accent-contrast)]">
              Show code at counter
            </span>
          </div>

          <div className="rounded-xl bg-black/20 p-4 text-center">
            <p className="text-xs uppercase tracking-widest opacity-85">Redemption code</p>
            <p className="mt-1 font-mono text-3xl font-bold tracking-[0.28em] tabular-nums">
              {initial.customer.redeemCode}
            </p>
            <p className="mt-1.5 text-xs opacity-85">
              Changes automatically after each redemption.
            </p>
          </div>

          <div className="space-y-2.5">
            {initial.usableRewards.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/12 px-4 py-3"
              >
                <div>
                  <p className="text-xl font-semibold tabular-nums">
                    {formatRupeesFromPaise(r.amountPaise)} off
                  </p>
                  <p className="text-xs opacity-90 tabular-nums">
                    Minimum bill {formatRupeesFromPaise(r.minBillPaise)}
                  </p>
                </div>
                <p className="text-xs font-medium opacity-90">
                  {r.daysLeft} day{r.daysLeft === 1 ? "" : "s"} left
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Current visit progress */}
      <section className="double-frame rounded-2xl bg-[var(--color-surface)] p-6 space-y-3">
        <p className="chapter-label">Membership pass</p>
        <h2 className="font-display text-xl font-semibold text-[var(--color-primary)]">
          Current visit cycle
        </h2>
        {initial.progress ? (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-2xl font-semibold tabular-nums text-[var(--color-text)]">
                {initial.progress.visitsCompleted}{" "}
                <span className="text-base font-normal text-[var(--color-muted)]">
                  of {initial.progress.visitsRequired} visits
                </span>
              </p>
              <p className="text-sm text-[var(--color-muted)] tabular-nums">
                {initial.progress.daysLeft} day{initial.progress.daysLeft === 1 ? "" : "s"} left
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-1" aria-hidden="true">
              {Array.from({ length: initial.progress.visitsRequired }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-3.5 w-3.5 rounded-full border ${
                    idx < initial.progress!.visitsCompleted
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)]"
                      : "border-[var(--color-border)] bg-[var(--color-bg)]"
                  }`}
                />
              ))}
            </div>
            <p className="text-sm text-[var(--color-muted)] tabular-nums">
              Cycle spend so far:{" "}
              <strong className="text-[var(--color-text)]">
                {formatRupeesFromPaise(initial.progress.spendPaise)}
              </strong>
            </p>
          </>
        ) : (
          <p className="text-sm text-[var(--color-muted)]">
            {initial.campaignActive
              ? "Share your mobile number on your next visit to start a fresh rewards cycle."
              : "No new rewards cycle is open right now."}
          </p>
        )}
      </section>

      {/* Visit history */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-[var(--color-text)]">
          Recent paid visits ({initial.customer.paidCount})
        </h2>
        {initial.history.length === 0 ? (
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-sm text-[var(--color-muted)]">
            Your paid bills will appear here once linked at the counter.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            {initial.history.map((b) => (
              <li key={b.id} className="flex items-start justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--color-text)]">
                    Bill #{b.number} · {formatDateTimeIst(b.paidAt)}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-muted)] truncate">
                    {b.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}
                  </p>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <p className="text-sm font-semibold text-[var(--color-text)]">
                    {formatRupeesFromPaise(b.totalPaise)}
                  </p>
                  {b.discountPaise > 0 && (
                    <p className="text-xs text-[var(--color-success)]">
                      −{formatRupeesFromPaise(b.discountPaise)} reward
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
