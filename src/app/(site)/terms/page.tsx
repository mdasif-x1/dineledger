import type { Metadata } from "next";
import { formatInr } from "@/lib/money";
import { getActiveCampaignRules } from "@/modules/loyalty";
import { requireSiteContext } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms & loyalty rules",
};

export default async function TermsPage() {
  const { restaurant } = await requireSiteContext();
  const campaign = await getActiveCampaignRules(restaurant.id);
  const ratePct = campaign ? (campaign.rateBps / 100).toFixed(campaign.rateBps % 100 === 0 ? 0 : 2) : null;

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="font-display text-[clamp(28px,5vw,42px)] font-semibold text-[var(--color-primary)]">
        Terms &amp; loyalty rules
      </h1>
      <div className="mt-6 space-y-5 text-base text-[var(--color-text)] leading-relaxed max-w-[65ch]">
        <p>
          Guest rewards at {restaurant.name} are issued on eligible paid bills placed directly at
          the restaurant. Payment is made at the counter outside this website.
        </p>
        <h2 className="font-display text-xl font-semibold text-[var(--color-text)] pt-2">
          Current reward programme
        </h2>
        {campaign ? (
          <ul className="list-disc pl-5 space-y-2">
            <li>
              Complete <strong>{campaign.visitsRequired} qualifying visits</strong> within{" "}
              <strong>{campaign.cycleDays} days</strong> to unlock a reward (programme v{campaign.version}).
            </li>
            <li>
              Reward calculation: <strong>{ratePct}%</strong> of total cycle spend (rounded down to a whole rupee)
              {campaign.floorPaise > 0 ? `, minimum ${formatInr(campaign.floorPaise)}` : ""}
              , capped at <strong>{formatInr(campaign.capPaise)}</strong>.
            </li>
            <li>
              Minimum bill to earn a stamp:{" "}
              <strong>{campaign.minBillPaise > 0 ? formatInr(campaign.minBillPaise) : "No minimum"}</strong>.
            </li>
            <li>
              Minimum bill to redeem a reward:{" "}
              <strong>{campaign.minRedeemMultiplier}× the reward value</strong>.
            </li>
            <li>
              Unlocked rewards remain valid for <strong>{campaign.rewardValidDays} days</strong>.
            </li>
          </ul>
        ) : (
          <p className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-[var(--color-muted)]">
            No new loyalty cycles are currently open at {restaurant.name}. Existing active cycles
            and unlocked rewards follow the rules shown on your signed-in rewards page.
          </p>
        )}
        <h2 className="font-display text-xl font-semibold text-[var(--color-text)] pt-2">
          General rules
        </h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>A paid bill with your phone number (at or above the minimum bill) adds one visit stamp and the amount actually paid.</li>
          <li>At most one stamp can be earned every 3 hours per guest.</li>
          <li>Each cycle locks in the rules active when its first stamp was earned. Changes affect new cycles only.</li>
          <li>After a cycle completes, your next eligible bill starts a new cycle even if your previous reward is unused.</li>
          <li>Unfinished cycles expire after their deadline.</li>
        </ul>
        <h2 className="font-display text-xl font-semibold text-[var(--color-text)] pt-2">
          Redemption and expiry
        </h2>
        <p>
          Rewards are single use, have no cash value, and reduce a later eligible bill. Redeeming
          requires the rotating 6-character code shown on your signed-in rewards page. Expired
          rewards cannot be reissued.
        </p>
        <h2 className="font-display text-xl font-semibold text-[var(--color-text)] pt-2">
          Website offers and prices
        </h2>
        <p>
          Displayed prices are current menu prices (view only). Offer notes on this website are
          informational only and do not apply an automatic billing discount.
        </p>
      </div>
    </article>
  );
}
