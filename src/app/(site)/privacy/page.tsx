import type { Metadata } from "next";
import { requireSiteContext } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy policy",
};

export default async function PrivacyPage() {
  const { restaurant } = await requireSiteContext();

  return (
    <div className="bg-[#faf6ef] py-12 sm:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-[#e5dccb] bg-white p-7 sm:p-10 shadow-[0_16px_40px_rgba(36,11,11,0.08)]">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#7f1d1d]">
          {restaurant.name}
        </p>
        <h1 className="font-display mt-1 text-[clamp(32px,5vw,48px)] uppercase text-[#4a1815]">
          Privacy policy
        </h1>
        <div className="mt-6 space-y-5 text-base text-[#334155] leading-relaxed max-w-[65ch]">
          <p>
            {restaurant.name} collects your mobile number and optional name only when shared at the
            counter or during table ordering to coordinate your meal and counter billing.
          </p>
          <h2 className="font-display text-2xl uppercase text-[#4a1815] pt-2">
            No unsolicited marketing or third-party trackers
          </h2>
          <p>
            Your phone number is never sold to third parties. This website does not run advertising
            pixels or third-party analytics trackers.
          </p>
          <h2 className="font-display text-2xl uppercase text-[#4a1815] pt-2">
            Data deletion requests
          </h2>
          <p>
            To request removal of your guest profile, speak with the manager at {restaurant.name}.
            Anonymous bill totals may be retained for accounting.
          </p>
        </div>
      </article>
    </div>
  );
}
