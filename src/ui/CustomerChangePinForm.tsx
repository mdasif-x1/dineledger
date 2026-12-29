"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiRequest } from "./apiClient";

export function CustomerChangePinForm() {
  const router = useRouter();
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPin !== confirmPin) {
      setError({ message: "New PIN and confirmation do not match." });
      return;
    }
    setSubmitting(true);
    const res = await apiRequest("/api/v1/auth/customer/change-pin", {
      method: "POST",
      body: { currentPin, newPin },
    });
    setSubmitting(false);
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    router.push("/rewards/login");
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
        <label htmlFor="cur-pin" className="block text-sm font-medium text-[var(--color-text)]">
          Current / temporary PIN
        </label>
        <input
          id="cur-pin"
          type="password"
          inputMode="numeric"
          maxLength={6}
          pattern="\d{6}"
          required
          value={currentPin}
          onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="mt-1.5 min-h-12 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-base tracking-[0.25em] tabular-nums"
        />
      </div>

      <div>
        <label htmlFor="new-pin" className="block text-sm font-medium text-[var(--color-text)]">
          Choose a new 6-digit PIN
        </label>
        <input
          id="new-pin"
          type="password"
          inputMode="numeric"
          maxLength={6}
          pattern="\d{6}"
          required
          value={newPin}
          onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="mt-1.5 min-h-12 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-base tracking-[0.25em] tabular-nums"
        />
      </div>

      <div>
        <label htmlFor="conf-pin" className="block text-sm font-medium text-[var(--color-text)]">
          Confirm new 6-digit PIN
        </label>
        <input
          id="conf-pin"
          type="password"
          inputMode="numeric"
          maxLength={6}
          pattern="\d{6}"
          required
          value={confirmPin}
          onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="mt-1.5 min-h-12 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 text-base tracking-[0.25em] tabular-nums"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="press-control min-h-12 w-full rounded-full bg-[var(--color-primary)] px-5 text-base font-medium text-[var(--color-primary-contrast)] disabled:opacity-60"
      >
        {submitting ? "Updating PIN…" : "Save new PIN"}
      </button>
      <p className="text-xs text-[var(--color-muted)]">
        After saving, you will sign in once with your new PIN for security.
      </p>
    </form>
  );
}
