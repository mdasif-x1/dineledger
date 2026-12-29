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
    <div>
      <section className="hero-band border-b border-[var(--color-band-line)] py-10 sm:py-12">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <p className="chapter-label text-[var(--color-accent)]">Our Craft</p>
          <h1 className="font-display mt-1.5 text-[clamp(32px,6vw,54px)] font-semibold text-[var(--color-band-ink)]">
            {restaurant.content.storyTitle || `About ${restaurant.name}`}
          </h1>
          <div className="rule-diamond rule-diamond-dark mx-auto mt-3 max-w-xs" aria-hidden="true">
            <span className="rule-diamond-mark" />
          </div>
          {restaurant.tagline && (
            <p className="mx-auto mt-3 max-w-lg text-base text-[var(--color-band-muted)]">
              {restaurant.tagline}
            </p>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        {kitchenPhoto && (
          <div className="double-frame overflow-hidden rounded-[16px] bg-[var(--color-surface-warm)] p-2 aspect-[4/3]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={kitchenPhoto.src}
              srcSet={kitchenPhoto.srcSet}
              sizes="(max-width: 896px) 100vw, 840px"
              alt={restaurant.gallery[0]?.alt ?? `${restaurant.name} kitchen`}
              width={960}
              height={720}
              className="h-full w-full rounded-[10px] object-cover"
            />
          </div>
        )}

        <div className="double-frame mt-8 rounded-[16px] bg-[var(--color-surface)] p-6 sm:p-8">
          <div className="max-w-[65ch] space-y-4 text-base text-[var(--color-text)] leading-relaxed whitespace-pre-line">
            {restaurant.content.story ? (
              <p>{restaurant.content.story}</p>
            ) : (
              <p>
                Welcome to {restaurant.name}. Visit us to browse our current kitchen menu and dine in person.
              </p>
            )}
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/menu"
              className="press-control inline-flex min-h-12 items-center rounded-full bg-[var(--color-primary)] px-6 text-sm font-semibold text-[var(--color-primary-contrast)]"
            >
              View menu
            </Link>
            <Link
              href="/visit"
              className="press-control inline-flex min-h-12 items-center rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-6 text-sm font-medium text-[var(--color-text)]"
            >
              Visit &amp; hours
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
