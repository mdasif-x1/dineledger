"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiRequest } from "./apiClient";

export function CustomerLoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await apiRequest<{ mustChange: boolean }>("/api/v1/auth/customer/login", {
      method: "POST",
      body: { phone, pin },
    });
    setSubmitting(false);
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    router.push(res.data.mustChange ? "/rewards/change-pin" : "/rewards");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] p-3 text-sm text-[#991B1B]"
        >
          <p>{error.message}</p>
          {error.requestId && (
            <p className="mt-1 font-mono text-xs opacity-80">Request ID: {error.requestId}</p>
          )}
        </div>
      )}

      <div>
        <label htmlFor="cust-phone" className="block text-sm font-medium text-[var(--color-text)]">
          Mobile number
        </label>
        <input
          id="cust-phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          required
          placeholder="10-digit mobile number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="mt-1.5 min-h-12 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-base text-[var(--color-text)]"
        />
      </div>

      <div>
        <label htmlFor="cust-pin" className="block text-sm font-medium text-[var(--color-text)]">
          6-digit PIN
        </label>
        <input
          id="cust-pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={6}
          pattern="\d{6}"
          required
          placeholder="••••••"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="mt-1.5 min-h-12 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-base tracking-[0.25em] tabular-nums text-[var(--color-text)]"
        />
        <p className="mt-1.5 text-xs text-[var(--color-muted)]">
          First time? Ask at the counter for your 6-digit temporary PIN. It stays valid for 72 hours.
        </p>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="press-control min-h-12 w-full rounded-full bg-[var(--color-primary)] px-5 text-base font-medium text-[var(--color-primary-contrast)] disabled:opacity-60"
      >
        {submitting ? "Signing in…" : "Sign in to rewards"}
      </button>
    </form>
  );
}
