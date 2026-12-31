"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiRequest } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export function StaffLoginForm(props: {
  area: "staff" | "owner";
  title: string;
  subtitle: string;
}) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await apiRequest<{ role: string; mustChange: boolean }>(
      "/api/v1/auth/staff/login",
      { method: "POST", body: { phone, password } },
    );
    setLoading(false);
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    if (res.data.mustChange) {
      router.push(props.area === "owner" ? "/owner/change-password" : "/staff/change-password");
      router.refresh();
      return;
    }
    const target =
      props.area === "owner" && res.data.role === "owner"
        ? "/owner"
        : props.area === "owner" && res.data.role !== "owner"
          ? "/staff"
          : "/staff";
    router.push(target);
    router.refresh();
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-gradient-to-br from-[#3f1414] via-[#2d0f0f] to-[#1a0707] px-4 py-10 text-[#0F172A]">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#fbbf24]/35 bg-white shadow-2xl">
        <div className="bg-gradient-to-r from-[#4a1815] to-[#3a1212] px-6 py-5 text-white">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#fbbf24]">
            {props.area === "owner" ? "Owner Portal" : "Staff Counter"}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{props.title}</h1>
          <p className="mt-1 text-xs text-white/80">{props.subtitle}</p>
        </div>
        <form onSubmit={onSubmit} className="p-6 space-y-4">
          {error && (
            <StatusBanner tone="error" message={error.message} requestId={error.requestId} />
          )}
          <div>
            <label htmlFor="staff-phone" className="block text-xs font-bold uppercase tracking-wider text-[#4a1815]">
              Mobile number
            </label>
            <input
              id="staff-phone"
              type="tel"
              inputMode="numeric"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile number"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#d6c7b2] bg-[#faf6ef]/50 px-3.5 text-base focus:border-[#4a1815] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="staff-password" className="block text-xs font-bold uppercase tracking-wider text-[#4a1815]">
              Password
            </label>
            <input
              id="staff-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#d6c7b2] bg-[#faf6ef]/50 px-3.5 text-base focus:border-[#4a1815] focus:outline-none"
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

export function StaffChangePasswordForm(props: { loginPath: string }) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError({ message: "New password and confirmation do not match." });
      return;
    }
    setLoading(true);
    const res = await apiRequest("/api/v1/auth/staff/change-password", {
      method: "POST",
      body: { currentPassword, newPassword },
    });
    setLoading(false);
    if (!res.ok) {
      setError({ message: res.error.message, requestId: res.error.requestId });
      return;
    }
    router.push(props.loginPath);
    router.refresh();
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-gradient-to-br from-[#3f1414] via-[#2d0f0f] to-[#1a0707] px-4 py-10 text-[#0F172A]">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#fbbf24]/35 bg-white shadow-2xl">
        <div className="bg-gradient-to-r from-[#4a1815] to-[#3a1212] px-6 py-5 text-white">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#fbbf24]">Security</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Change password</h1>
          <p className="mt-1 text-xs text-white/80">
            Set a personal password of at least 10 characters before continuing.
          </p>
        </div>
        <form onSubmit={onSubmit} className="p-6 space-y-4">
          {error && (
            <StatusBanner tone="error" message={error.message} requestId={error.requestId} />
          )}
          <div>
            <label htmlFor="cur-pw" className="block text-xs font-bold uppercase tracking-wider text-[#4a1815]">
              Current / temporary password
            </label>
            <input
              id="cur-pw"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#d6c7b2] bg-[#faf6ef]/50 px-3.5 text-base focus:border-[#4a1815] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="block text-xs font-bold uppercase tracking-wider text-[#4a1815]">
              New password (10+ characters)
            </label>
            <input
              id="new-pw"
              type="password"
              minLength={10}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#d6c7b2] bg-[#faf6ef]/50 px-3.5 text-base focus:border-[#4a1815] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="conf-pw" className="block text-xs font-bold uppercase tracking-wider text-[#4a1815]">
              Confirm new password
            </label>
            <input
              id="conf-pw"
              type="password"
              minLength={10}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#d6c7b2] bg-[#faf6ef]/50 px-3.5 text-base focus:border-[#4a1815] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-11 w-full rounded-full bg-[#4a1815] px-4 text-xs font-bold uppercase tracking-widest text-white hover:bg-[#7f1d1d] disabled:opacity-60 transition"
          >
            {loading ? "Saving…" : "Save password"}
          </button>
        </form>
      </div>
    </div>
  );
}
