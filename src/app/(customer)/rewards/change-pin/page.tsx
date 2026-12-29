import type { Metadata } from "next";
import { requirePageSession } from "@/platform/pageAuth";
import { CustomerChangePinForm } from "@/ui/CustomerChangePinForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Change PIN" };

export default async function CustomerChangePinPage() {
  await requirePageSession({
    roles: ["customer"],
    loginPath: "/rewards/login",
    allowWhenMustChangeSecret: true,
  });

  return (
    <div className="mx-auto max-w-md py-6">
      <h1 className="font-display text-[clamp(28px,6vw,38px)] font-semibold text-[var(--color-primary)]">
        Set your new PIN
      </h1>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        Replace your temporary PIN before viewing your rewards balance.
      </p>
      <div className="mt-6 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <CustomerChangePinForm />
      </div>
    </div>
  );
}
