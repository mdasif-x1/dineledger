"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiRequest } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export function AdminLoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await apiRequest("/api/v1/admin/auth/login", {
      method: "POST",
      body: { phone, password, totpCode },
    });
    setLoading(false);
    if (!res.ok) return setError({ message: res.error.message, requestId: res.error.requestId });
    router.push("/admin");
    router.refresh();
  }

  return (
    <div
      className="min-h-dvh flex items-center justify-center bg-[#F8FAFC] px-4 py-10 text-[#0F172A]"
      style={{ fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}
    >
      <div className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h1 className="text-xl font-semibold">Platform Admin</h1>
        <p className="mt-1 text-xs text-[#475569]">
          Restricted to operations host. Password and 6-digit TOTP authenticator code required.
        </p>
        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
          <div>
            <label htmlFor="adm-phone" className="block text-sm font-medium">
              Mobile number
            </label>
            <input
              id="adm-phone"
              type="tel"
              inputMode="numeric"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-[#CBD5E1] px-3 text-base"
            />
          </div>
          <div>
            <label htmlFor="adm-pw" className="block text-sm font-medium">
              Password
            </label>
            <input
              id="adm-pw"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-[#CBD5E1] px-3 text-base"
            />
          </div>
          <div>
            <label htmlFor="adm-totp" className="block text-sm font-medium">
              6-digit TOTP code
            </label>
            <input
              id="adm-totp"
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="mt-1 min-h-12 w-full rounded-lg border border-[#CBD5E1] px-3 font-mono text-base tracking-[0.25em]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-12 w-full rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
