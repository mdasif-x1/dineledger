import type { Metadata } from "next";
import { CustomerLoginForm } from "@/ui/CustomerLoginForm";

export const metadata: Metadata = { title: "Rewards login" };

export default function CustomerLoginPage() {
  return (
    <div className="mx-auto max-w-md py-6">
      <h1 className="font-display text-[clamp(28px,6vw,38px)] font-semibold text-[var(--color-primary)]">
        Rewards login
      </h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Sign in with your mobile number and 6-digit PIN to see your visits and unlocked rewards.
      </p>
      <div className="mt-6 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <CustomerLoginForm />
      </div>
    </div>
  );
}
