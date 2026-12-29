import Link from "next/link";
import { resolveImage } from "@/lib/imageUrl";
import { formatInr } from "@/lib/money";
import { isWithinOfferWindow } from "@/lib/time";
import { findActiveCampaign } from "@/modules/loyalty";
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
  const [menu, campaign] = await Promise.all([
    getPublicMenu(restaurant.id),
    findActiveCampaign(restaurant.id),
  ]);

  const allItems = menu.categories.flatMap((c) => c.items);
  const featuredItems = allItems.filter((item) => item.featured);
  const signatureItems = (featuredItems.length > 0 ? featuredItems : allItems).slice(0, 6);
  // Match hero caption strictly to the dish shown in the hero photo (DESIGN.md §2 & §5).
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
    <div>
      {/* 1. Hero: Full-bleed atmospheric poster on mobile (Dishoom x Masque), Nawabi arch split on desktop */}
      <section className="hero-band border-b border-[var(--color-band-line)]">
        {/* Mobile (< 1024px): Full-bleed edge-to-edge dining room spread with rich bottom gradient scrim */}
        <div className="relative lg:hidden">
          {heroImage && (
            <div className="relative h-[68dvh] min-h-[460px] max-h-[580px] w-full overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroImage.src}
                srcSet={heroImage.srcSet}
                sizes="100vw"
                alt={
                  restaurant.hero?.alt ??
                  heroDish?.image?.alt ??
                  heroDish?.name ??
                  restaurant.name
                }
                width={960}
                height={960}
                fetchPriority="high"
                className="h-full w-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(to top, var(--color-band) 4%, rgba(36, 4, 12, 0.86) 36%, rgba(36, 4, 12, 0.36) 72%, rgba(36, 4, 12, 0.45) 100%)",
                }}
              />
            </div>
          )}

          <div
            className={`px-4 pb-7 sm:px-6 ${
              heroImage ? "relative z-10 -mt-56 pt-4" : "pt-8 pb-8"
            }`}
          >
            <div className="hero-rise">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/35 px-3 py-1 text-xs font-medium text-[var(--color-band-ink)] backdrop-blur-xs">
                <ClockIcon className="h-3.5 w-3.5 text-[var(--color-accent)] shrink-0" />
                <span>{openStatus.label}</span>
              </div>

              <p className="chapter-label mt-3.5 text-[var(--color-accent)]">
                House of flavour &amp; craft
              </p>

              <h1 className="font-display mt-1 text-[clamp(44px,12vw,60px)] font-semibold leading-[0.98] text-[var(--color-band-ink)]">
                {restaurant.name}
              </h1>

              {restaurant.tagline && (
                <p className="mt-2.5 max-w-[38ch] text-base leading-snug text-[#F3E8DC]">
                  {restaurant.tagline}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <Link
                  href="/menu"
                  className="cta-sheen press-control inline-flex min-h-12 items-center rounded-full bg-[var(--color-accent)] px-6 text-sm font-semibold text-[var(--color-accent-contrast)]"
                >
                  Explore menu
                </Link>
                <Link
                  href="/rewards/login"
                  className="press-control inline-flex min-h-12 items-center rounded-full border border-white/25 bg-black/30 px-5 text-sm font-medium text-[var(--color-band-ink)]"
                >
                  Guest rewards
                </Link>
              </div>

              {menu.categories.length > 0 && (
                <dl className="mt-6 grid max-w-xs grid-cols-2 gap-4 border-t border-[var(--color-band-line)] pt-4 text-xs">
                  <div>
                    <dt className="uppercase tracking-[0.14em] text-[var(--color-band-muted)]">
                      Menu sections
                    </dt>
                    <dd className="font-display mt-0.5 text-2xl font-semibold tabular-nums text-[var(--color-accent)]">
                      {menu.categories.length}
                    </dd>
                  </div>
                  <div>
                    <dt className="uppercase tracking-[0.14em] text-[var(--color-band-muted)]">
                      Dishes served
                    </dt>
                    <dd className="font-display mt-0.5 text-2xl font-semibold tabular-nums text-[var(--color-band-ink)]">
                      {allItems.length}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          </div>
        </div>

        {/* Desktop (>= 1024px): Broadsheet editorial split + Nawabi arch portrait frame */}
        <div className="mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:pt-12 lg:pb-14">
          <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:items-center lg:gap-14">
            <div className="hero-rise min-w-0">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--color-band-line)] bg-white/5 px-3.5 py-1.5 text-xs font-medium text-[var(--color-band-ink)]">
                <ClockIcon className="h-3.5 w-3.5 text-[var(--color-accent)] shrink-0" />
                <span>{openStatus.label}</span>
              </div>

              <p className="chapter-label mt-5 text-[var(--color-accent)]">
                House of flavour &amp; craft
              </p>

              <h2 className="font-display mt-1.5 text-[clamp(52px,5.4vw,76px)] font-semibold leading-[1.01] text-[var(--color-band-ink)]">
                {restaurant.name}
              </h2>

              {restaurant.tagline && (
                <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-[var(--color-band-muted)]">
                  {restaurant.tagline}
                </p>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/menu"
                  className="cta-sheen press-control inline-flex min-h-12 items-center rounded-full bg-[var(--color-accent)] px-7 text-sm font-semibold text-[var(--color-accent-contrast)]"
                >
                  Explore menu
                </Link>
                <Link
                  href="/rewards/login"
                  className="press-control inline-flex min-h-12 items-center rounded-full border border-[var(--color-band-line)] bg-white/5 px-6 text-sm font-medium text-[var(--color-band-ink)] hover:border-[var(--color-accent)]"
                >
                  Guest rewards
                </Link>
              </div>

              {menu.categories.length > 0 && (
                <dl className="mt-8 grid max-w-sm grid-cols-2 gap-4 border-t border-[var(--color-band-line)] pt-5 text-xs">
                  <div>
                    <dt className="uppercase tracking-[0.14em] text-[var(--color-band-muted)]">
                      Menu sections
                    </dt>
                    <dd className="font-display mt-1 text-2xl font-semibold tabular-nums text-[var(--color-accent)]">
                      {menu.categories.length}
                    </dd>
                  </div>
                  <div>
                    <dt className="uppercase tracking-[0.14em] text-[var(--color-band-muted)]">
                      Dishes served
                    </dt>
                    <dd className="font-display mt-1 text-2xl font-semibold tabular-nums text-[var(--color-band-ink)]">
                      {allItems.length}
                    </dd>
                  </div>
                </dl>
              )}
            </div>

            <div className="hero-rise-delay mx-auto w-full min-w-0">
              <div className="arch-frame w-full max-w-full overflow-hidden">
                <div className="arch-frame-inner bg-[var(--color-band-deep)]">
                  {heroImage ? (
                    <div className="aspect-[4/4] w-full overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={heroImage.src}
                        srcSet={heroImage.srcSet}
                        sizes="44vw"
                        alt={
                          restaurant.hero?.alt ??
                          heroDish?.image?.alt ??
                          heroDish?.name ??
                          restaurant.name
                        }
                        width={960}
                        height={960}
                        fetchPriority="high"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex aspect-[4/4] w-full flex-col items-center justify-center p-8 text-center">
                      <span className="chapter-label text-[var(--color-accent)]">Signature plate</span>
                      <p className="font-display mt-2 text-3xl font-semibold text-[var(--color-band-ink)]">
                        {heroDish ? heroDish.name : restaurant.name}
                      </p>
                    </div>
                  )}

                  {heroDish ? (
                    <div className="flex items-center justify-between gap-2.5 overflow-hidden border-t border-[var(--color-band-line)] bg-[var(--color-band-deep)] px-4 py-3.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <DietMark diet={heroDish.diet} />
                        <span className="truncate text-sm font-medium text-[var(--color-band-ink)]">
                          {heroDish.name}
                        </span>
                      </div>
                      <span className="shrink-0 tabular-nums text-sm font-semibold text-[var(--color-accent)]">
                        {formatInr(heroDish.pricePaise)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2.5 overflow-hidden border-t border-[var(--color-band-line)] bg-[var(--color-band-deep)] px-4 py-3.5">
                      <span className="truncate text-sm font-medium text-[var(--color-band-ink)]">
                        The {restaurant.name} Table
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-accent)]">
                        Dine-in &amp; Counter
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Native CSS scroll-snap tasting strip on dark band (up to 6 signature dishes) */}
          {signatureItems.length > 1 && (
            <div className="mt-4 pt-6 border-t border-[var(--color-band-line)] lg:mt-10 lg:pt-7">
              <div className="flex items-center justify-between gap-3 mb-4">
                <p className="chapter-label text-[var(--color-band-muted)]">
                  Signature tasting row
                </p>
                <span className="text-[11px] text-[var(--color-band-muted)]">Swipe &rarr;</span>
              </div>
              <div className="snap-row pb-1" aria-label="Signature dishes">
                {signatureItems.map((dish) => {
                  const img = resolveImage(dish.image?.publicId);
                  return (
                    <Link
                      key={dish.id}
                      href={`/menu#item-${dish.id}`}
                      className="snap-item card-lift press-control flex w-60 items-center gap-3 rounded-xl border border-[var(--color-band-line)] bg-white/[0.05] p-2.5 sm:w-64"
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
                          className="h-14 w-14 shrink-0 rounded-lg object-cover border border-white/10"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[var(--color-band-line)] bg-[var(--color-band-deep)] font-display text-sm font-semibold text-[var(--color-accent)]">
                          {dish.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <DietMark diet={dish.diet} />
                          <span className="truncate text-sm font-medium text-[var(--color-band-ink)]">
                            {dish.name}
                          </span>
                        </div>
                        <p className="mt-0.5 tabular-nums text-sm font-semibold text-[var(--color-accent)]">
                          {formatInr(dish.pricePaise)}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Current Offers (Bombay Sweet Shop energy x Dishoom broadsheet frame; honest counter-only note) */}
      {activeOffers.length > 0 && (
        <section aria-labelledby="offers-heading" className="bg-[var(--color-bg)] py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-xl text-center">
              <p className="chapter-label">House notes</p>
              <h2
                id="offers-heading"
                className="font-display mt-1.5 text-3xl sm:text-4xl font-semibold text-[var(--color-primary)]"
              >
                Current offers
              </h2>
              <div className="rule-diamond mt-3 mx-auto max-w-xs" aria-hidden="true">
                <span className="rule-diamond-mark" />
              </div>
              <p className="mt-2.5 text-xs text-[var(--color-muted)]">
                Shown at counter only — no automatic billing discount.
              </p>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {activeOffers.map((offer) => {
                const offerImg = resolveImage(offer.image);
                return (
                  <article
                    key={offer.id}
                    className="double-frame card-lift flex flex-col overflow-hidden rounded-[14px] bg-[var(--color-surface)] sm:flex-row"
                  >
                    {offerImg ? (
                      <div className="aspect-[16/9] sm:aspect-auto sm:w-44 shrink-0 overflow-hidden bg-[var(--color-surface-warm)]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={offerImg.src}
                          srcSet={offerImg.srcSet}
                          sizes="220px"
                          alt={offer.title}
                          width={320}
                          height={180}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex sm:w-28 shrink-0 items-center justify-center bg-[var(--color-accent)] px-4 py-3 sm:py-6 text-center text-[var(--color-accent-contrast)]">
                        <span className="text-[11px] font-bold uppercase tracking-[0.16em]">
                          Counter note
                        </span>
                      </div>
                    )}
                    <div className="flex flex-1 flex-col justify-center p-5 sm:p-6">
                      <h3 className="font-display text-2xl font-semibold text-[var(--color-primary)] leading-snug">
                        {offer.title}
                      </h3>
                      <p className="mt-1.5 text-sm text-[var(--color-text)] leading-relaxed">
                        {offer.text}
                      </p>
                      {(offer.startsOn || offer.endsOn) && (
                        <p className="mt-3 text-xs font-medium text-[var(--color-muted)] tabular-nums">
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
          </div>
        </section>
      )}

      {/* 3. Category poster cards (Tall 3:4 portrait tiles with deep caption plaque; Bombay Sweet Shop x Khoya) */}
      {showCategories && (
        <section
          aria-labelledby="categories-heading"
          className="border-t border-[var(--color-border)] bg-[var(--color-surface-warm)] py-12 sm:py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="chapter-label">Browse by section</p>
                <h2
                  id="categories-heading"
                  className="font-display mt-1 text-3xl sm:text-4xl font-semibold text-[var(--color-text)]"
                >
                  From the kitchen
                </h2>
              </div>
              <Link
                href="/menu"
                className="press-control inline-flex min-h-11 items-center rounded-full border border-[var(--color-primary)] px-5 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-[var(--color-primary-contrast)]"
              >
                Full menu &rarr;
              </Link>
            </div>

            <div
              className={`mt-8 grid grid-cols-2 gap-3.5 sm:gap-5 ${
                menu.categories.length === 5
                  ? "sm:grid-cols-3 lg:grid-cols-5"
                  : menu.categories.length === 3
                    ? "sm:grid-cols-3"
                    : "sm:grid-cols-3 lg:grid-cols-4"
              }`}
            >
              {menu.categories.map((cat, idx) => {
                const firstPhoto = cat.items.find((i) => i.image?.publicId);
                const img = resolveImage(firstPhoto?.image?.publicId);
                const isLastOddMobile =
                  menu.categories.length % 2 === 1 && idx === menu.categories.length - 1;
                return (
                  <Link
                    key={cat.id}
                    href={`/menu#cat-${cat.id}`}
                    className={`card-lift press-control group flex flex-col overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] min-w-0 ${
                      isLastOddMobile ? "col-span-2 sm:col-span-1" : ""
                    }`}
                  >
                    {img ? (
                      <div
                        className={`${
                          isLastOddMobile ? "aspect-[16/8] sm:aspect-[3/4]" : "aspect-[3/4]"
                        } w-full overflow-hidden bg-[var(--color-band)]`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.src}
                          srcSet={img.srcSet}
                          sizes={isLastOddMobile ? "(max-width: 639px) 92vw, 22vw" : "(max-width: 639px) 46vw, 22vw"}
                          alt={cat.name}
                          width={480}
                          height={640}
                          loading="lazy"
                          className="img-zoom h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      /* Solid jewel-tone typographic poster card for photo-less categories */
                      <div
                        className={`hero-band flex ${
                          isLastOddMobile ? "aspect-[16/8] sm:aspect-[3/4]" : "aspect-[3/4]"
                        } w-full flex-col items-center justify-center p-5 text-center border-b border-[var(--color-band-line)]`}
                      >
                        <span className="rule-diamond-mark mb-3 opacity-80" aria-hidden="true" />
                        <span className="font-display text-xl font-semibold leading-snug text-[var(--color-band-ink)]">
                          {cat.name}
                        </span>
                        <span className="mt-2 text-[11px] uppercase tracking-[0.16em] text-[var(--color-accent)]">
                          Explore
                        </span>
                      </div>
                    )}
                    <div className="mt-auto flex items-baseline justify-between gap-2 bg-[var(--color-band-deep)] px-3 py-2.5 sm:px-3.5 sm:py-3 text-[var(--color-band-ink)]">
                      <h3 className="min-w-0 text-[13px] font-semibold leading-tight sm:text-sm sm:truncate">
                        {cat.name}
                      </h3>
                      <span className="shrink-0 tabular-nums text-xs text-[var(--color-accent)] font-medium">
                        {cat.items.length}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4. Popular / featured dishes — printed broadsheet cards (double brass frame + dotted leaders) */}
      {showFeatured && (
        <section
          aria-labelledby="featured-heading"
          className="border-t border-[var(--color-border)] bg-[var(--color-bg)] py-12 sm:py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-xl text-center">
              <p className="chapter-label">Selected favourites</p>
              <h2
                id="featured-heading"
                className="font-display mt-1.5 text-3xl sm:text-4xl font-semibold text-[var(--color-primary)]"
              >
                Popular dishes
              </h2>
              <div className="rule-diamond mt-3 mx-auto max-w-xs" aria-hidden="true">
                <span className="rule-diamond-mark" />
              </div>
            </div>

            <div
              className={`mt-8 grid gap-4 sm:grid-cols-2 ${
                signatureItems.length === 4 || signatureItems.length === 2
                  ? "lg:grid-cols-2"
                  : "lg:grid-cols-3"
              }`}
            >
              {signatureItems.map((dish) => {
                const img = resolveImage(dish.image?.publicId);
                return (
                  <Link
                    key={dish.id}
                    href={`/menu#item-${dish.id}`}
                    className="double-frame card-lift flex gap-4 rounded-[14px] bg-[var(--color-surface)] p-5 min-w-0"
                  >
                    {img && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={img.src}
                        srcSet={img.srcSet}
                        sizes="104px"
                        alt={dish.image?.alt ?? dish.name}
                        width={104}
                        height={104}
                        loading="lazy"
                        className="h-24 w-24 sm:h-26 sm:w-26 shrink-0 rounded-xl object-cover border border-[var(--color-border)] bg-[var(--color-surface-warm)]"
                      />
                    )}
                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start gap-2">
                          <span className="mt-1 shrink-0">
                            <DietMark diet={dish.diet} />
                          </span>
                          <h3 className="font-display text-lg font-semibold text-[var(--color-text)] leading-snug">
                            {dish.name}
                          </h3>
                        </div>
                        {dish.description && (
                          <p className="mt-1.5 text-sm text-[var(--color-muted)] line-clamp-2 leading-relaxed">
                            {dish.description}
                          </p>
                        )}
                      </div>
                      <div className="mt-3 flex items-baseline gap-2">
                        <span className="menu-leader" aria-hidden="true" />
                        <span className="tabular-nums text-base font-bold text-[var(--color-primary)] shrink-0">
                          {formatInr(dish.pricePaise)}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4b. Guest Rewards Spotlight (live campaign rules from DB) */}
      {campaign && campaign.active && (
        <section aria-labelledby="rewards-spotlight-heading" className="border-t border-[var(--color-border)] bg-[var(--color-surface-warm)] py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="double-frame rounded-[16px] bg-[var(--color-surface)] p-6 sm:p-10">
              <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-center">
                <div>
                  <p className="chapter-label">Guest Loyalty Pass</p>
                  <h2
                    id="rewards-spotlight-heading"
                    className="font-display mt-1.5 text-3xl sm:text-4xl font-semibold text-[var(--color-primary)]"
                  >
                    Dine with us, earn on every visit
                  </h2>
                  <p className="mt-3 max-w-[54ch] text-base text-[var(--color-text)] leading-relaxed">
                    Share your mobile number when settling your bill at the counter to collect visit stamps automatically.
                  </p>
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <Link
                      href="/rewards/login"
                      className="press-control inline-flex min-h-12 items-center rounded-full bg-[var(--color-primary)] px-6 text-sm font-semibold text-[var(--color-primary-contrast)]"
                    >
                      Check your rewards pass
                    </Link>
                    <Link
                      href="/terms"
                      className="inline-flex min-h-12 items-center px-3 text-sm font-semibold text-[var(--color-primary)] hover:underline"
                    >
                      Full programme rules &rarr;
                    </Link>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 sm:p-5">
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-muted)]">
                      Visits to unlock
                    </dt>
                    <dd className="font-display mt-1 text-2xl font-semibold tabular-nums text-[var(--color-primary)]">
                      {campaign.visitsRequired} visits
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-muted)]">
                      Reward rate
                    </dt>
                    <dd className="font-display mt-1 text-2xl font-semibold tabular-nums text-[var(--color-primary)]">
                      {(campaign.rateBps / 100).toFixed(campaign.rateBps % 100 === 0 ? 0 : 1)}% back
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-muted)]">
                      Max reward value
                    </dt>
                    <dd className="font-display mt-1 text-xl font-semibold tabular-nums text-[var(--color-text)]">
                      {formatInr(campaign.capPaise)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-muted)]">
                      Cycle window
                    </dt>
                    <dd className="font-display mt-1 text-xl font-semibold tabular-nums text-[var(--color-text)]">
                      {campaign.cycleDays} days
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 5. Our kitchen / story — dramatic dark heritage spread (Dishoom x Masque) */}
      {showStory && (
        <section
          aria-labelledby="story-heading"
          className="hero-band border-y border-[var(--color-band-line)] py-14 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-center lg:gap-14">
              {storyImage && (
                <div className="double-frame-dark min-w-0 rounded-[16px] p-3">
                  <div className="aspect-[4/3] overflow-hidden rounded-[10px]">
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
                </div>
              )}
              <div className="min-w-0 max-w-[58ch]">
                <p className="chapter-label text-[var(--color-accent)]">Our craft</p>
                <h2
                  id="story-heading"
                  className="font-display mt-2 text-3xl sm:text-5xl font-semibold leading-[1.08] text-[var(--color-band-ink)]"
                >
                  {restaurant.content.storyTitle || "Our kitchen"}
                </h2>
                <div className="rule-diamond rule-diamond-dark mt-4 max-w-[180px]" aria-hidden="true">
                  <span className="rule-diamond-mark" />
                </div>
                <p className="mt-5 text-base leading-relaxed text-[var(--color-band-muted)] whitespace-pre-line">
                  {restaurant.content.story}
                </p>
                <Link
                  href="/about"
                  className="press-control mt-7 inline-flex min-h-12 items-center rounded-full border border-[var(--color-accent)] px-6 text-sm font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-contrast)]"
                >
                  Read our story &rarr;
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. Gallery preview — asymmetric magazine triptych */}
      {showGallery && (
        <section aria-labelledby="gallery-heading" className="bg-[var(--color-bg)] py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="chapter-label">From the table</p>
                <h2
                  id="gallery-heading"
                  className="font-display mt-1 text-3xl sm:text-4xl font-semibold text-[var(--color-text)]"
                >
                  Inside {restaurant.name}
                </h2>
              </div>
              <Link
                href="/gallery"
                className="min-h-11 inline-flex items-center text-sm font-semibold text-[var(--color-primary)] hover:underline"
              >
                View gallery &rarr;
              </Link>
            </div>

            {(() => {
              const previewPhotos = restaurant.gallery.slice(0, 3);
              const count = previewPhotos.length;
              const gridClass =
                count >= 3
                  ? "md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] md:grid-rows-2"
                  : count === 2
                    ? "md:grid-cols-2"
                    : "max-w-3xl";
              return (
                <div className={`mt-7 grid grid-cols-[minmax(0,1fr)] gap-4 ${gridClass}`}>
                  {previewPhotos.map((photo, idx) => {
                    const img = resolveImage(photo.publicId);
                    if (!img) return null;
                    const isLeadTriptych = count >= 3 && idx === 0;
                    return (
                      <figure
                        key={photo.publicId}
                        className={`flex flex-col overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] min-w-0 ${
                          isLeadTriptych ? "md:row-span-2" : ""
                        }`}
                      >
                        <div
                          className={`w-full overflow-hidden bg-[var(--color-surface-warm)] ${
                            isLeadTriptych
                              ? "aspect-[4/3] md:aspect-auto md:flex-1 md:min-h-[320px]"
                              : count >= 3
                                ? "aspect-[16/10]"
                                : "aspect-[4/3]"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.src}
                            srcSet={img.srcSet}
                            sizes={
                              isLeadTriptych
                                ? "(max-width: 767px) 96vw, 58vw"
                                : count >= 3
                                  ? "(max-width: 767px) 96vw, 38vw"
                                  : "(max-width: 767px) 96vw, 48vw"
                            }
                            alt={photo.alt}
                            width={640}
                            height={480}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        {photo.alt && (
                          <figcaption className="mt-auto px-4 py-2.5 text-xs text-[var(--color-muted)] border-t border-[var(--color-border)]">
                            {photo.alt}
                          </figcaption>
                        )}
                      </figure>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </section>
      )}

      {/* 7. Visit: broadsheet double-frame card with crisp hours ledger & actions */}
      <section
        aria-labelledby="visit-heading"
        className="border-t border-[var(--color-border)] bg-[var(--color-surface-warm)] py-12 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="double-frame rounded-[16px] bg-[var(--color-surface)] p-6 sm:p-10">
            <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
              <div>
                <p className="chapter-label">Hospitality</p>
                <h2
                  id="visit-heading"
                  className="font-display mt-1.5 text-3xl sm:text-4xl font-semibold text-[var(--color-primary)]"
                >
                  Visit {restaurant.name}
                </h2>
                {restaurant.content.address && (
                  <p className="mt-4 text-base text-[var(--color-text)] leading-relaxed max-w-[44ch]">
                    {restaurant.content.address}
                  </p>
                )}

                <div className="mt-7 flex flex-wrap gap-2.5">
                  {telHref && (
                    <a
                      href={telHref}
                      className="press-control inline-flex min-h-12 items-center gap-2 rounded-full bg-[var(--color-primary)] px-6 text-sm font-semibold text-[var(--color-primary-contrast)]"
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
                      className="press-control inline-flex min-h-12 items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-5 text-sm font-medium text-[var(--color-text)] hover:border-[var(--color-brass)]"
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
                      className="press-control inline-flex min-h-12 items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-5 text-sm font-medium text-[var(--color-text)] hover:border-[var(--color-brass)]"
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
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-5">
                  <h3 className="chapter-label text-[var(--color-text)]">Opening hours (IST)</h3>
                  <dl className="mt-3 divide-y divide-[var(--color-border)] text-sm">
                    {restaurant.hours
                      .slice()
                      .sort((a, b) => a.day - b.day)
                      .map((h) => (
                        <div key={h.day} className="flex items-center justify-between py-2.5">
                          <dt className="text-[var(--color-muted)]">
                            {DAY_NAMES[h.day] ?? `Day ${h.day}`}
                          </dt>
                          <dd className="tabular-nums font-semibold text-[var(--color-text)]">
                            {h.closed ? "Closed" : `${h.open} – ${h.close}`}
                          </dd>
                        </div>
                      ))}
                  </dl>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
