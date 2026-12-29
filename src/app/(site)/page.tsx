import Link from "next/link";
import { resolveImage } from "@/lib/imageUrl";
import { formatInr } from "@/lib/money";
import { isWithinOfferWindow } from "@/lib/time";
import { getPublicMenu } from "@/modules/menu";
import { requireSiteContext } from "@/platform/siteContext";
import {
  ClockIcon,
  DietMark,
  MapPinIcon,
  MessageIcon,
  PhoneIcon,
  StarIcon,
} from "@/ui/SiteIcons";

export const dynamic = "force-dynamic";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export default async function HomePage() {
  const { restaurant, openStatus } = await requireSiteContext();
  const menu = await getPublicMenu(restaurant.id);

  const allItems = menu.categories.flatMap((c) => c.items);
  const featuredItems = allItems.filter((item) => item.featured);
  const signatureItems = (featuredItems.length > 0 ? featuredItems : allItems).slice(0, 6);
  // Match hero caption strictly to the dish actually shown in the hero photo (DESIGN.md §2).
  const matchedHeroDish = restaurant.hero?.publicId
    ? allItems.find((item) => item.image?.publicId === restaurant.hero?.publicId) ?? null
    : signatureItems[0] ?? null;
  const heroDish = restaurant.hero?.publicId ? matchedHeroDish : (signatureItems[0] ?? null);
  const heroImage =
    resolveImage(restaurant.hero?.publicId) ??
    resolveImage(heroDish?.image?.publicId) ??
    null;

  const activeOffers = restaurant.sections.offers
    ? restaurant.offers.filter((offer) => isWithinOfferWindow(offer.startsOn, offer.endsOn))
    : [];
  const showCategories = restaurant.sections.categories && menu.categories.length > 0;
  const showFeatured = restaurant.sections.featured && signatureItems.length > 0;
  const storyImage = resolveImage(restaurant.gallery[0]?.publicId);
  const showStory = restaurant.sections.story && Boolean(restaurant.content.story);
  const showGallery = restaurant.sections.gallery && restaurant.gallery.length > 0;

  const telHref = restaurant.content.phone
    ? `tel:${restaurant.content.phone.replace(/\s+/g, "")}`
    : null;
  const waHref = restaurant.content.whatsapp
    ? `https://wa.me/${restaurant.content.whatsapp.replace(/\D/g, "")}`
    : null;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      {/* 1. Signature dishes hero (DESIGN.md §6 & Hallmark rule 12: headline + sentence + action + signature visual above fold) */}
      <section className="pt-8 pb-10 sm:pt-12 sm:pb-16">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-12">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-muted)]">
              <ClockIcon className="h-4 w-4 text-[var(--color-primary)]" />
              <span>{openStatus.label}</span>
            </p>
            <h1 className="font-display mt-3 text-[clamp(34px,7.5vw,66px)] font-semibold leading-[1.06] text-[var(--color-primary)]">
              {restaurant.name}
            </h1>
            {restaurant.tagline && (
              <p className="mt-3 max-w-[46ch] text-lg text-[var(--color-text)] leading-relaxed">
                {restaurant.tagline}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/menu"
                className="press-control inline-flex min-h-12 items-center rounded-full bg-[var(--color-primary)] px-6 text-sm font-medium text-[var(--color-primary-contrast)]"
              >
                Explore menu
              </Link>
              <Link
                href="/rewards/login"
                className="press-control inline-flex min-h-12 items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-6 text-sm font-medium text-[var(--color-text)]"
              >
                Guest rewards
              </Link>
            </div>
          </div>

          {/* Primary hero frame: single focal dish, fixed aspect ratio, no text pasted over photo */}
          <div className="min-w-0">
            {heroImage ? (
              <div className="overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface-warm)]">
                <div className="aspect-[4/3] w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={heroImage.src}
                    srcSet={heroImage.srcSet}
                    sizes="(max-width: 1023px) 100vw, 48vw"
                    alt={restaurant.hero?.alt ?? heroDish?.image?.alt ?? heroDish?.name ?? restaurant.name}
                    width={960}
                    height={720}
                    fetchPriority="high"
                    className="h-full w-full object-cover"
                  />
                </div>
                {heroDish && (
                  <div className="flex items-center justify-between gap-3 bg-[var(--color-surface)] px-4 py-3 border-t border-[var(--color-border)]">
                    <div className="flex items-center gap-2 min-w-0">
                      <DietMark diet={heroDish.diet} />
                      <span className="text-sm font-medium text-[var(--color-text)] truncate">
                        {heroDish.name}
                      </span>
                    </div>
                    <span className="tabular-nums text-sm font-semibold text-[var(--color-primary)] shrink-0">
                      {formatInr(heroDish.pricePaise)}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex aspect-[4/3] w-full flex-col justify-end rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface-warm)] p-6">
                <p className="font-display text-2xl font-semibold text-[var(--color-primary)]">
                  {heroDish ? heroDish.name : restaurant.name}
                </p>
                {heroDish && (
                  <p className="mt-1 text-sm text-[var(--color-muted)]">
                    {formatInr(heroDish.pricePaise)}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Native CSS scroll-snap signature strip (up to 6 dishes, zero drag JS) */}
        {signatureItems.length > 1 && (
          <div className="mt-8 snap-row pb-2" aria-label="Signature dishes">
            {signatureItems.map((dish) => {
              const img = resolveImage(dish.image?.publicId);
              return (
                <Link
                  key={dish.id}
                  href={`/menu#item-${dish.id}`}
                  className="snap-item press-control flex w-56 items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5 sm:w-64"
                >
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={img.src}
                      srcSet={img.srcSet}
                      sizes="64px"
                      alt={dish.image?.alt ?? dish.name}
                      width={64}
                      height={64}
                      loading="lazy"
                      className="h-14 w-14 rounded-lg object-cover shrink-0 bg-[var(--color-surface-warm)]"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface-warm)] text-xs font-semibold text-[var(--color-primary)]">
                      {dish.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <DietMark diet={dish.diet} />
                      <span className="truncate text-sm font-medium text-[var(--color-text)]">
                        {dish.name}
                      </span>
                    </div>
                    <p className="tabular-nums mt-0.5 text-sm font-semibold text-[var(--color-primary)]">
                      {formatInr(dish.pricePaise)}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Offers (DECISIONS.md §2.1: framed split card with optional image, manual swipe, zero billing effect) */}
      {activeOffers.length > 0 && (
        <section aria-labelledby="offers-heading" className="py-8 sm:py-12 border-t border-[var(--color-border)]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="offers-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-text)]">
              Current offers
            </h2>
            <p className="text-xs text-[var(--color-muted)]">
              Shown at counter only — no automatic billing discount.
            </p>
          </div>
          <div className="mt-5 snap-row pb-2">
            {activeOffers.map((offer) => {
              const offerImg = resolveImage(offer.image);
              return (
                <article
                  key={offer.id}
                  className="snap-item flex w-[min(92%,460px)] flex-col overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] sm:flex-row"
                >
                  {offerImg && (
                    <div className="aspect-[16/9] sm:aspect-auto sm:w-40 shrink-0 overflow-hidden bg-[var(--color-surface-warm)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={offerImg.src}
                        srcSet={offerImg.srcSet}
                        sizes="200px"
                        alt={offer.title}
                        width={320}
                        height={180}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col justify-center p-5">
                    <span className="inline-flex w-fit items-center rounded-full bg-[var(--color-accent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-accent-contrast)]">
                      House note
                    </span>
                    <h3 className="font-display mt-2.5 text-xl font-semibold text-[var(--color-primary)]">
                      {offer.title}
                    </h3>
                    <p className="mt-1 text-sm text-[var(--color-text)] leading-relaxed">
                      {offer.text}
                    </p>
                    {(offer.startsOn || offer.endsOn) && (
                      <p className="mt-3 text-xs text-[var(--color-muted)] tabular-nums">
                        {offer.startsOn && offer.endsOn
                          ? `Valid ${offer.startsOn} to ${offer.endsOn}`
                          : offer.endsOn
                            ? `Valid until ${offer.endsOn}`
                            : `From ${offer.startsOn}`}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Category cards (scroll-snap on phones, crisp grid on desktop) */}
      {showCategories && (
        <section aria-labelledby="categories-heading" className="py-8 sm:py-12 border-t border-[var(--color-border)]">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="categories-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-text)]">
              From the kitchen
            </h2>
            <Link href="/menu" className="min-h-12 inline-flex items-center text-sm font-medium text-[var(--color-primary)] hover:underline">
              Full menu
            </Link>
          </div>
          <div
            className={`mt-5 grid grid-cols-2 gap-3 sm:gap-4 ${
              menu.categories.length === 5
                ? "sm:grid-cols-3 lg:grid-cols-5"
                : menu.categories.length === 3
                  ? "sm:grid-cols-3"
                  : "sm:grid-cols-3 lg:grid-cols-4"
            }`}
          >
            {menu.categories.map((cat) => {
              const firstPhoto = cat.items.find((i) => i.image?.publicId);
              const img = resolveImage(firstPhoto?.image?.publicId);
              return (
                <Link
                  key={cat.id}
                  href={`/menu#cat-${cat.id}`}
                  className="press-control group overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] min-w-0"
                >
                  {img ? (
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--color-surface-warm)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.src}
                        srcSet={img.srcSet}
                        sizes="(max-width: 639px) 46vw, 24vw"
                        alt={cat.name}
                        width={640}
                        height={480}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex aspect-[4/3] w-full items-center justify-center bg-[var(--color-surface-warm)] px-3">
                      <span className="font-display text-lg font-semibold text-[var(--color-primary)] text-center">
                        {cat.name}
                      </span>
                    </div>
                  )}
                  <div className="px-3.5 py-3 flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--color-text)] truncate">
                      {cat.name}
                    </h3>
                    <span className="text-xs text-[var(--color-muted)] tabular-nums shrink-0">
                      {cat.items.length}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Popular / featured dishes (1:1 fixed aspect ratio; never a substitute photo!) */}
      {showFeatured && (
        <section aria-labelledby="featured-heading" className="py-8 sm:py-12 border-t border-[var(--color-border)]">
          <h2 id="featured-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-text)]">
            Popular dishes
          </h2>
          <div
            className={`mt-5 grid gap-4 sm:grid-cols-2 ${
              signatureItems.length === 4 || signatureItems.length === 2
                ? "lg:grid-cols-2"
                : "lg:grid-cols-3"
            }`}
          >
            {signatureItems.map((dish) => {
              const img = resolveImage(dish.image?.publicId);
              return (
                <article
                  key={dish.id}
                  className="flex gap-4 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 min-w-0"
                >
                  {img && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={img.src}
                      srcSet={img.srcSet}
                      sizes="96px"
                      alt={dish.image?.alt ?? dish.name}
                      width={96}
                      height={96}
                      loading="lazy"
                      className="h-24 w-24 rounded-xl object-cover shrink-0 bg-[var(--color-surface-warm)]"
                    />
                  )}
                  <div className="min-w-0 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start gap-2">
                        <span className="mt-1 shrink-0">
                          <DietMark diet={dish.diet} />
                        </span>
                        <h3 className="text-base font-semibold text-[var(--color-text)] leading-snug">
                          {dish.name}
                        </h3>
                      </div>
                      {dish.description && (
                        <p className="mt-1 text-sm text-[var(--color-muted)] line-clamp-2">
                          {dish.description}
                        </p>
                      )}
                    </div>
                    <p className="tabular-nums mt-2 text-base font-semibold text-[var(--color-primary)]">
                      {formatInr(dish.pricePaise)}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. Our kitchen / story */}
      {showStory && (
        <section aria-labelledby="story-heading" className="py-10 sm:py-16 border-t border-[var(--color-border)]">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center lg:gap-12">
            {storyImage && (
              <div className="overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface-warm)] aspect-[4/3]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={storyImage.src}
                  srcSet={storyImage.srcSet}
                  sizes="(max-width: 1023px) 100vw, 45vw"
                  alt={restaurant.gallery[0]?.alt ?? `${restaurant.name} kitchen`}
                  width={960}
                  height={720}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div className="min-w-0 max-w-[60ch]">
              <h2 id="story-heading" className="font-display text-2xl sm:text-4xl font-semibold leading-tight text-[var(--color-primary)]">
                {restaurant.content.storyTitle || "Our kitchen"}
              </h2>
              <p className="mt-4 text-base text-[var(--color-text)] leading-relaxed whitespace-pre-line">
                {restaurant.content.story}
              </p>
              <Link
                href="/about"
                className="mt-5 inline-flex min-h-12 items-center text-sm font-medium text-[var(--color-primary)] hover:underline"
              >
                Read more about us
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 6. Gallery preview */}
      {showGallery && (
        <section aria-labelledby="gallery-heading" className="py-8 sm:py-12 border-t border-[var(--color-border)]">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="gallery-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-text)]">
              Inside {restaurant.name}
            </h2>
            <Link href="/gallery" className="min-h-12 inline-flex items-center text-sm font-medium text-[var(--color-primary)] hover:underline">
              View gallery
            </Link>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {restaurant.gallery.slice(0, 3).map((photo) => {
              const img = resolveImage(photo.publicId);
              if (!img) return null;
              return (
                <div
                  key={photo.publicId}
                  className="overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface-warm)] aspect-[4/3]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.src}
                    srcSet={img.srcSet}
                    sizes="(max-width: 639px) 48vw, 32vw"
                    alt={photo.alt}
                    width={640}
                    height={480}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. Visit: address, hours, map link, Call, WhatsApp, un-gated Google review button */}
      <section aria-labelledby="visit-heading" className="py-10 sm:py-14 border-t border-[var(--color-border)]">
        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-2">
            <div>
              <h2 id="visit-heading" className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-primary)]">
                Visit {restaurant.name}
              </h2>
              {restaurant.content.address && (
                <p className="mt-3 text-base text-[var(--color-text)] leading-relaxed">
                  {restaurant.content.address}
                </p>
              )}

              <div className="mt-6 flex flex-wrap gap-2.5">
                {telHref && (
                  <a
                    href={telHref}
                    className="press-control inline-flex min-h-12 items-center gap-2 rounded-full bg-[var(--color-primary)] px-5 text-sm font-medium text-[var(--color-primary-contrast)]"
                  >
                    <PhoneIcon />
                    <span>Call</span>
                  </a>
                )}
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="press-control inline-flex min-h-12 items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-5 text-sm font-medium text-[var(--color-text)]"
                  >
                    <MessageIcon />
                    <span>WhatsApp</span>
                  </a>
                )}
                {restaurant.content.mapUrl && (
                  <a
                    href={restaurant.content.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="press-control inline-flex min-h-12 items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-5 text-sm font-medium text-[var(--color-text)]"
                  >
                    <MapPinIcon />
                    <span>Directions</span>
                  </a>
                )}
                {restaurant.reviewUrl && (
                  <a
                    href={restaurant.reviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="press-control inline-flex min-h-12 items-center gap-2 rounded-full bg-[var(--color-accent)] px-5 text-sm font-semibold text-[var(--color-accent-contrast)]"
                  >
                    <StarIcon />
                    <span>Leave a Google review</span>
                  </a>
                )}
              </div>
            </div>

            {restaurant.hours.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-[var(--color-text)]">Opening hours (IST)</h3>
                <dl className="mt-3 divide-y divide-[var(--color-border)] text-sm">
                  {restaurant.hours
                    .slice()
                    .sort((a, b) => a.day - b.day)
                    .map((h) => (
                      <div key={h.day} className="flex items-center justify-between py-2">
                        <dt className="text-[var(--color-muted)]">{DAY_NAMES[h.day] ?? `Day ${h.day}`}</dt>
                        <dd className="tabular-nums font-medium text-[var(--color-text)]">
                          {h.closed ? "Closed" : `${h.open} – ${h.close}`}
                        </dd>
                      </div>
                    ))}
                </dl>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
