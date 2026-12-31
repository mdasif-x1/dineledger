import type { Metadata } from "next";
import { requireSiteContext } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms & dining policy",
};

export default async function TermsPage() {
  const { restaurant } = await requireSiteContext();

  return (
    <div className="bg-[#faf6ef] py-12 sm:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-[#e5dccb] bg-white p-7 sm:p-10 shadow-[0_16px_40px_rgba(36,11,11,0.08)]">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#7f1d1d]">
          {restaurant.name}
        </p>
        <h1 className="font-display mt-1 text-[clamp(32px,5vw,48px)] uppercase text-[#4a1815]">
          Terms &amp; dining policy
        </h1>
        <div className="mt-6 space-y-5 text-base text-[#334155] leading-relaxed max-w-[65ch]">
          <p>
            Orders placed through {restaurant.name}&apos;s QR table menu are sent directly to the
            kitchen and settled at the counter at the end of your meal.
          </p>
          <p className="text-sm text-[#64748b]">
            For any billing questions, please speak with our counter staff before leaving the
            restaurant.
          </p>
        </div>
      </article>
    </div>
  );
}
