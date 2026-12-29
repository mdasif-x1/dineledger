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
    <div
      className="min-h-dvh flex items-center justify-center bg-[#F8FAFC] px-4 py-10 text-[#0F172A]"
      style={{ fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}
    >
      <div className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h1 className="text-xl font-semibold">{props.title}</h1>
        <p className="mt-1 text-sm text-[#475569]">{props.subtitle}</p>
        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          {error && (
            <StatusBanner tone="error" message={error.message} requestId={error.requestId} />
          )}
          <div>
            <label htmlFor="staff-phone" className="block text-sm font-medium text-[#0F172A]">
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
              className="mt-1 min-h-12 w-full rounded-lg border border-[#CBD5E1] px-3 text-base"
            />
          </div>
          <div>
            <label htmlFor="staff-password" className="block text-sm font-medium text-[#0F172A]">
              Password
            </label>
            <input
              id="staff-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-[#CBD5E1] px-3 text-base"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-12 w-full rounded-lg bg-[#0F172A] px-4 text-sm font-medium text-white disabled:opacity-60"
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
    <div
      className="min-h-dvh flex items-center justify-center bg-[#F8FAFC] px-4 py-10 text-[#0F172A]"
      style={{ fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}
    >
      <div className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h1 className="text-xl font-semibold">Change password</h1>
        <p className="mt-1 text-sm text-[#475569]">
          Set a personal password of at least 10 characters before continuing.
        </p>
        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          {error && (
            <StatusBanner tone="error" message={error.message} requestId={error.requestId} />
          )}
          <div>
            <label htmlFor="cur-pw" className="block text-sm font-medium">
              Current / temporary password
            </label>
            <input
              id="cur-pw"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-[#CBD5E1] px-3 text-base"
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="block text-sm font-medium">
              New password (10+ characters)
            </label>
            <input
              id="new-pw"
              type="password"
              minLength={10}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-[#CBD5E1] px-3 text-base"
            />
          </div>
          <div>
            <label htmlFor="conf-pw" className="block text-sm font-medium">
              Confirm new password
            </label>
            <input
              id="conf-pw"
              type="password"
              minLength={10}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-[#CBD5E1] px-3 text-base"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-12 w-full rounded-lg bg-[#0F172A] px-4 text-sm font-medium text-white disabled:opacity-60"
          >
            {loading ? "Saving…" : "Save password"}
          </button>
        </form>
      </div>
    </div>
  );
}
