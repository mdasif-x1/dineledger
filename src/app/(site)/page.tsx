import Link from "next/link";
import { resolveImage } from "@/lib/imageUrl";
import { formatInr } from "@/lib/money";
import { isWithinOfferWindow } from "@/lib/time";
import { getPublicMenu } from "@/modules/menu";
import { requireSiteContext } from "@/platform/siteContext";
import { HeroRotatingTable } from "@/ui/HeroRotatingTable";
import {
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
      {/* 1. Hero: Rotating Linen Table matching 01-hero-rotating-table.png */}
      <HeroRotatingTable
        restaurantName={restaurant.name}
        tagline={restaurant.tagline || restaurant.content.story.slice(0, 140)}
        openLabel={openStatus.label}
        isOpen={openStatus.isOpen}
        fallbackHeroSrc={heroImage?.src ?? null}
        dishes={signatureItems.map((d) => ({
          id: d.id,
          name: d.name,
          description: d.description,
          pricePaise: d.pricePaise,
          diet: d.diet,
          imageSrc: resolveImage(d.image?.publicId, "thumb")?.src ?? null,
        }))}
      />

      {/* 2. Current Offers (06-offers.png crimson promo banner style, real DB offers only) */}
      {activeOffers.length > 0 && (
        <section aria-labelledby="offers-heading" className="bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-xl text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#b91c1c]">House notes</p>
              <h2
                id="offers-heading"
                className="font-display mt-1 text-4xl sm:text-5xl uppercase text-[#7f1d1d]"
              >
                Current Offers
              </h2>
              <p className="mt-2 text-xs text-[#64748b]">
                Shown at counter only — no automatic billing discount.
              </p>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-2">
              {activeOffers.map((offer) => {
                const offerImg = resolveImage(offer.image);
                return (
                  <article
                    key={offer.id}
                    className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-[#7f1d1d] via-[#991b1b] to-[#581c1c] p-6 sm:p-8 text-white shadow-[0_16px_40px_rgba(127,29,29,0.22)] sm:flex-row sm:items-center gap-6"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#fbbf24]">
                        {restaurant.name} · Counter Offer
                      </p>
                      <h3 className="font-display mt-1.5 text-3xl sm:text-4xl uppercase leading-[0.95] text-white">
                        {offer.title}
                      </h3>
                      <p className="mt-2.5 text-sm text-white/90 leading-relaxed">
                        {offer.text}
                      </p>
                      {(offer.startsOn || offer.endsOn) && (
                        <p className="mt-2 text-xs font-semibold text-[#fbbf24] tabular-nums">
                          {offer.startsOn && offer.endsOn
                            ? `Valid ${offer.startsOn} to ${offer.endsOn}`
                            : offer.endsOn
                              ? `Valid until ${offer.endsOn}`
                              : `From ${offer.startsOn}`}
                        </p>
                      )}
                      <div className="mt-5">
                        <Link
                          href="/menu"
                          className="inline-flex min-h-10 items-center rounded-full bg-[#fbbf24] px-5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0f172a] shadow hover:bg-white transition"
                        >
                          Explore menu &rarr;
                        </Link>
                      </div>
                    </div>
                    {offerImg && (
                      <div className="h-32 w-32 sm:h-36 sm:w-36 shrink-0 self-center overflow-hidden rounded-full border-4 border-[#fbbf24]/70 shadow-xl">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={offerImg.src}
                          srcSet={offerImg.srcSet}
                          sizes="160px"
                          alt={offer.title}
                          width={160}
                          height={160}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 3. The Kitchen & Category Cards (03-kitchen.png dark banner + overlapping white cards) */}
      {showCategories && (
        <section
          aria-labelledby="categories-heading"
          className="bg-[#faf6ef] pb-14 sm:pb-20"
        >
          <div className="bg-gradient-to-br from-[#2d0f0f] via-[#4a1815] to-[#1e1b18] pt-12 pb-24 text-white">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#fbbf24]">
                    &mdash; The Kitchen
                  </p>
                  <h2
                    id="categories-heading"
                    className="font-display mt-2 text-4xl sm:text-6xl uppercase leading-[0.95] text-white"
                  >
                    Crafted Fresh,{" "}
                    <span className="text-[#fbbf24]">Served Hot</span>
                  </h2>
                </div>
                <Link
                  href="/menu"
                  className="inline-flex min-h-10 items-center rounded-full border border-[#fbbf24]/40 bg-white/10 px-5 text-[11px] font-bold uppercase tracking-[0.14em] text-white hover:bg-[#fbbf24] hover:text-[#0f172a] transition"
                >
                  See the menu &rarr;
                </Link>
              </div>
            </div>
          </div>

          <div className="mx-auto -mt-14 max-w-6xl px-4 sm:px-6">
            <div
              className={`grid grid-cols-2 gap-4 sm:gap-5 ${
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
                const minPrice = cat.items.reduce(
                  (min, item) => (item.pricePaise < min ? item.pricePaise : min),
                  cat.items[0]?.pricePaise ?? 0,
                );
                const isLastOddMobile =
                  menu.categories.length % 2 === 1 && idx === menu.categories.length - 1;
                return (
                  <Link
                    key={cat.id}
                    href={`/menu#cat-${cat.id}`}
                    className={`group flex flex-col overflow-hidden rounded-2xl bg-white shadow-[0_12px_32px_rgba(15,23,42,0.1)] transition hover:-translate-y-1 min-w-0 ${
                      isLastOddMobile ? "col-span-2 sm:col-span-1" : ""
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#2d0f0f]">
                      {img ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={img.src}
                          srcSet={img.srcSet}
                          sizes="(max-width: 639px) 46vw, 24vw"
                          alt={cat.name}
                          width={480}
                          height={360}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center px-4 pt-10 pb-4 text-center">
                          <span className="font-display text-2xl uppercase text-[#fbbf24]">
                            {cat.name}
                          </span>
                        </div>
                      )}
                      <span className="absolute top-3 left-3 rounded-full bg-[#fbbf24] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#0f172a] shadow">
                        {cat.items.length} dishes
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <h3 className="font-display text-xl sm:text-2xl uppercase leading-tight text-[#0f172a]">
                          {cat.name}
                        </h3>
                        <p className="mt-1 text-xs font-medium text-[#991b1b] truncate">
                          {cat.items.slice(0, 2).map((i) => i.name).join(" · ")}
                        </p>
                      </div>
                      {minPrice > 0 && (
                        <div className="mt-3 flex items-center justify-between border-t border-[#f1f5f9] pt-2.5 text-xs">
                          <span className="text-[#64748b]">From</span>
                          <span className="font-bold text-[#0f172a] tabular-nums">
                            {formatInr(minPrice)}
                          </span>
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4. The Menu Book (07-menu-book.png 2-page cream spread with chapter index & dotted dish rows) */}
      {showFeatured && (
        <section
          aria-labelledby="featured-heading"
          className="bg-white py-14 sm:py-20"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#991b1b]">
                &mdash; The Menu &mdash;
              </p>
              <h2
                id="featured-heading"
                className="font-display mt-1 text-4xl sm:text-6xl uppercase text-[#7f1d1d]"
              >
                Open The <span className="text-[#eab308]">Book</span>
              </h2>
            </div>

            <div className="mt-8 grid overflow-hidden rounded-2xl border border-[#e5dccb] bg-[#f7f1e3] shadow-[0_24px_60px_rgba(15,23,42,0.14)] md:grid-cols-2">
              {/* Left book page: Story + Chapter Index */}
              <div className="border-b md:border-b-0 md:border-r border-[#e5dccb] p-6 sm:p-10 flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#991b1b]">
                    Welcome to
                  </p>
                  <h3 className="font-display mt-1 text-3xl sm:text-4xl uppercase text-[#7f1d1d]">
                    {restaurant.name}
                  </h3>
                  <p className="mt-2.5 text-sm text-[#475569] leading-relaxed">
                    {restaurant.tagline || restaurant.content.story.slice(0, 140)}
                  </p>

                  <ul className="mt-6 divide-y divide-[#e5dccb] text-sm">
                    {menu.categories.slice(0, 6).map((cat, idx) => (
                      <li key={cat.id}>
                        <Link
                          href={`/menu#cat-${cat.id}`}
                          className="flex items-center justify-between py-2.5 text-[#0f172a] hover:text-[#991b1b] transition"
                        >
                          <span className="font-medium">{cat.name}</span>
                          <span className="tabular-nums text-xs font-bold text-[#991b1b]">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.18em] text-[#94a3b8]">
                  01
                </p>
              </div>

              {/* Right book page: Signature dishes with dotted leaders */}
              <div className="p-6 sm:p-10 flex flex-col justify-between bg-[#faf6ec]">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#991b1b]">
                    Chapter I
                  </p>
                  <h3 className="font-display mt-1 text-3xl sm:text-4xl uppercase text-[#7f1d1d]">
                    Signature Dishes
                  </h3>

                  <div className="mt-6 space-y-4">
                    {signatureItems.map((dish) => (
                      <Link
                        key={dish.id}
                        href={`/menu#item-${dish.id}`}
                        className="group block"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="shrink-0">
                            <DietMark diet={dish.diet} />
                          </span>
                          <span className="font-semibold text-sm text-[#7f1d1d] group-hover:underline">
                            {dish.name}
                          </span>
                          <span className="flex-1 border-b border-dotted border-[#cbd5e1]" aria-hidden="true" />
                          <span className="shrink-0 tabular-nums text-sm font-bold text-[#991b1b]">
                            {formatInr(dish.pricePaise)}
                          </span>
                        </div>
                        {dish.description && (
                          <p className="mt-0.5 pl-5 text-xs text-[#64748b] line-clamp-1">
                            {dish.description}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between pt-4 border-t border-[#e5dccb]">
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#94a3b8]">
                    02
                  </span>
                  <Link
                    href="/menu"
                    className="inline-flex min-h-9 items-center rounded-full bg-[#7f1d1d] px-4 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#991b1b] transition"
                  >
                    Open full menu &rarr;
                  </Link>
                </div>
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

      {/* 6. Gallery: Expanding Dining Strips (04-dining-strips.png) */}
      {showGallery && (
        <section aria-labelledby="gallery-heading" className="bg-white py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#991b1b]">
                &mdash; Food &amp; Dining &mdash;
              </p>
              <h2
                id="gallery-heading"
                className="font-display mt-1 text-4xl sm:text-6xl uppercase text-[#7f1d1d]"
              >
                Dining at {restaurant.name}
              </h2>
              <div className="mt-3">
                <Link
                  href="/gallery"
                  className="text-xs font-bold uppercase tracking-wider text-[#991b1b] hover:underline"
                >
                  View full gallery &rarr;
                </Link>
              </div>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:flex lg:h-[360px] lg:gap-3">
              {restaurant.gallery.slice(0, 6).map((photo, idx) => {
                const img = resolveImage(photo.publicId);
                if (!img) return null;
                return (
                  <Link
                    key={photo.publicId}
                    href="/gallery"
                    className={`group relative overflow-hidden rounded-2xl bg-[#2d0f0f] aspect-[3/4] lg:aspect-auto lg:h-full lg:transition-all lg:duration-500 ${
                      idx === 0 ? "lg:flex-[2.2]" : "lg:flex-1 lg:hover:flex-[2]"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.src}
                      srcSet={img.srcSet}
                      sizes="(max-width: 1023px) 46vw, 30vw"
                      alt={photo.alt || restaurant.name}
                      width={640}
                      height={480}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    {photo.alt && (
                      <span className="absolute bottom-3 left-3 right-3 text-xs font-bold uppercase tracking-wider text-white truncate">
                        {photo.alt}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 7. Visit & Hours: Crimson Rounded Card (09-every-night-has-a-mood.png) */}
      <section aria-labelledby="visit-heading" className="bg-[#faf6ef] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="rounded-3xl bg-gradient-to-br from-[#881337] via-[#7f1d1d] to-[#581c1c] p-6 sm:p-10 text-white shadow-[0_20px_50px_rgba(127,29,29,0.28)]">
            <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#fbbf24]">
                  Hospitality
                </p>
                <h2
                  id="visit-heading"
                  className="font-display mt-1.5 text-4xl sm:text-5xl uppercase text-white"
                >
                  Visit {restaurant.name}
                </h2>
                {restaurant.content.address && (
                  <p className="mt-4 text-base text-white/90 leading-relaxed max-w-[44ch]">
                    {restaurant.content.address}
                  </p>
                )}

                <div className="mt-7 flex flex-wrap gap-2.5">
                  {telHref && (
                    <a
                      href={telHref}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#fbbf24] px-5 text-xs font-bold uppercase tracking-wider text-[#0f172a] shadow hover:bg-white transition"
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
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/20 transition"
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
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/20 transition"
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
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-xs font-bold uppercase tracking-wider text-[#7f1d1d] hover:bg-[#fbbf24] transition"
                    >
                      <StarIcon />
                      <span>Leave a review</span>
                    </a>
                  )}
                </div>
              </div>

              {restaurant.hours.length > 0 && (
                <div className="rounded-2xl bg-white p-6 text-[#0f172a] shadow-xl">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#991b1b]">
                    Opening hours (IST)
                  </h3>
                  <dl className="mt-3 divide-y divide-[#f1f5f9] text-sm">
                    {restaurant.hours
                      .slice()
                      .sort((a, b) => a.day - b.day)
                      .map((h) => (
                        <div key={h.day} className="flex items-center justify-between py-2.5">
                          <dt className="text-[#64748b]">
                            {DAY_NAMES[h.day] ?? `Day ${h.day}`}
                          </dt>
                          <dd className="tabular-nums font-semibold text-[#0f172a]">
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
