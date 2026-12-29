import type { Metadata } from "next";
import { requireSiteContext } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy policy",
};

export default async function PrivacyPage() {
  const { restaurant } = await requireSiteContext();

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="font-display text-[clamp(28px,5vw,42px)] font-semibold text-[var(--color-primary)]">
        Privacy policy
      </h1>
      <div className="mt-6 space-y-5 text-base text-[var(--color-text)] leading-relaxed max-w-[65ch]">
        <p>
          {restaurant.name} collects your mobile number and optional name only when you choose to
          join the guest rewards programme at the counter. It is used to record visits, calculate
          loyalty rewards, and let you sign in to view your progress.
        </p>
        <h2 className="font-display text-xl font-semibold text-[var(--color-text)] pt-2">
          No unsolicited marketing or third-party trackers
        </h2>
        <p>
          Your phone number is not used for promotional messages without separate consent, and is
          never sold to third parties. This website does not run advertising pixels or third-party
          analytics trackers.
        </p>
        <h2 className="font-display text-xl font-semibold text-[var(--color-text)] pt-2">
          Login security
        </h2>
        <p>
          Temporary login PINs are sent once via WhatsApp by staff and expire after 72 hours. You
          must change your PIN on first login. Passwords and PINs are stored only as Argon2id
          cryptographic hashes — never in plain text.
        </p>
        <h2 className="font-display text-xl font-semibold text-[var(--color-text)] pt-2">
          Data deletion requests
        </h2>
        <p>
          To request removal of your guest profile and rewards login, speak with the manager at{" "}
          {restaurant.name}. Anonymous bill totals may be retained for accounting.
        </p>
      </div>
    </article>
  );
}
