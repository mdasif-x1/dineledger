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
    <div className="min-h-dvh flex items-center justify-center bg-gradient-to-br from-[#3f1414] via-[#2d0f0f] to-[#1a0707] px-4 py-10 text-[#0F172A]">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#fbbf24]/35 bg-white shadow-2xl">
        <div className="bg-gradient-to-r from-[#4a1815] to-[#3a1212] px-6 py-5 text-white">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#fbbf24]">Operations</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Platform Admin</h1>
          <p className="mt-1 text-xs text-white/80">
            Restricted to operations host. Password and 6-digit TOTP authenticator code required.
          </p>
        </div>
        <form onSubmit={onSubmit} className="p-6 space-y-4">
          {error && <StatusBanner tone="error" message={error.message} requestId={error.requestId} />}
          <div>
            <label htmlFor="adm-phone" className="block text-xs font-bold uppercase tracking-wider text-[#4a1815]">
              Mobile number
            </label>
            <input
              id="adm-phone"
              type="tel"
              inputMode="numeric"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#d6c7b2] bg-[#faf6ef]/50 px-3.5 text-base focus:border-[#4a1815] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="adm-pw" className="block text-xs font-bold uppercase tracking-wider text-[#4a1815]">
              Password
            </label>
            <input
              id="adm-pw"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#d6c7b2] bg-[#faf6ef]/50 px-3.5 text-base focus:border-[#4a1815] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="adm-totp" className="block text-xs font-bold uppercase tracking-wider text-[#4a1815]">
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
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#d6c7b2] bg-[#faf6ef]/50 px-3.5 font-mono text-base tracking-[0.25em] focus:border-[#4a1815] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-11 w-full rounded-full bg-[#4a1815] px-4 text-xs font-bold uppercase tracking-widest text-white hover:bg-[#7f1d1d] disabled:opacity-60 transition"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
