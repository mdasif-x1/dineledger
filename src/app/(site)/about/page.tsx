import type { Metadata } from "next";
import Link from "next/link";
import { resolveImage } from "@/lib/imageUrl";
import { requireSiteContext } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "About",
};

export default async function AboutPage() {
  const { restaurant } = await requireSiteContext();
  const kitchenPhoto = resolveImage(restaurant.gallery[0]?.publicId);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="font-display text-[clamp(30px,6vw,48px)] font-semibold text-[var(--color-primary)]">
        {restaurant.content.storyTitle || `About ${restaurant.name}`}
      </h1>
      {restaurant.tagline && (
        <p className="mt-2 text-lg text-[var(--color-muted)]">{restaurant.tagline}</p>
      )}

      {kitchenPhoto && (
        <div className="mt-8 overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface-warm)] aspect-[4/3]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={kitchenPhoto.src}
            srcSet={kitchenPhoto.srcSet}
            sizes="(max-width: 896px) 100vw, 840px"
            alt={restaurant.gallery[0]?.alt ?? `${restaurant.name} kitchen`}
            width={960}
            height={720}
            className="h-full w-full object-cover"
          />
        </div>
      )}

      <div className="mt-8 max-w-[65ch] space-y-4 text-base text-[var(--color-text)] leading-relaxed whitespace-pre-line">
        {restaurant.content.story ? (
          <p>{restaurant.content.story}</p>
        ) : (
          <p>
            Welcome to {restaurant.name}. Visit us to browse our current kitchen menu and dine in person.
          </p>
        )}
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/menu"
          className="press-control inline-flex min-h-12 items-center rounded-full bg-[var(--color-primary)] px-6 text-sm font-medium text-[var(--color-primary-contrast)]"
        >
          View menu
        </Link>
        <Link
          href="/visit"
          className="press-control inline-flex min-h-12 items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-6 text-sm font-medium text-[var(--color-text)]"
        >
          Visit &amp; hours
        </Link>
      </div>
    </div>
  );
}
