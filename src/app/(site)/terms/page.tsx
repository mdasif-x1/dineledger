import type { Metadata } from "next";
import { requireSiteContext } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms & dining policy",
};

export default async function TermsPage() {
  const { restaurant } = await requireSiteContext();

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="font-display text-[clamp(28px,5vw,42px)] font-semibold text-[var(--color-primary)]">
        Terms &amp; dining policy
      </h1>
      <div className="mt-6 space-y-5 text-base text-[var(--color-text)] leading-relaxed max-w-[65ch]">
        <p>
          Orders placed through {restaurant.name}&apos;s QR table menu are sent directly to the
          kitchen and settled at the counter at the end of your meal.
        </p>
        <p className="text-sm text-[var(--color-muted)]">
          For any billing questions, please speak with our counter staff before leaving the
          restaurant.
        </p>
      </div>
    </article>
  );
}
