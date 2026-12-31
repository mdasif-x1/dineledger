import type { Metadata } from "next";
import Link from "next/link";
import { resolveImage } from "@/lib/imageUrl";
import { requireSiteContext } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gallery",
};

export default async function GalleryPage() {
  const { restaurant } = await requireSiteContext();
  const photos = restaurant.sections.gallery ? restaurant.gallery : [];

  return (
    <div>
      <section className="bg-gradient-to-b from-[#faf6ef] to-white border-b border-[#e2e8f0] py-10 sm:py-14">
        <div className="mx-auto max-w-6xl px-4 text-center sm:px-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#991b1b]">{restaurant.name}</p>
          <h1 className="font-display mt-1 text-[clamp(44px,8vw,72px)] uppercase leading-[0.95] text-[#7f1d1d]">
            Dining at {restaurant.name}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-[#475569]">
            Plates, copperware, and moments from {restaurant.name}.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {photos.length === 0 ? (
          <div className="double-frame rounded-[16px] bg-[var(--color-surface)] p-8 text-center">
            <p className="font-display text-xl font-semibold text-[var(--color-text)]">
              No photos published yet
            </p>
            <Link
              href="/menu"
              className="press-control mt-5 inline-flex min-h-12 items-center rounded-full bg-[var(--color-primary)] px-6 text-sm font-medium text-[var(--color-primary-contrast)]"
            >
              View menu
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((photo) => {
              const img = resolveImage(photo.publicId);
              if (!img) return null;
              return (
                <figure
                  key={photo.publicId}
                  className="double-frame card-lift group overflow-hidden rounded-[16px] bg-[var(--color-surface)]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--color-surface-warm)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.src}
                      srcSet={img.srcSet}
                      sizes="(max-width: 639px) 100vw, (max-width: 1023px) 48vw, 32vw"
                      alt={photo.alt}
                      width={640}
                      height={480}
                      loading="lazy"
                      className="img-zoom h-full w-full object-cover"
                    />
                  </div>
                  <figcaption className="border-t border-[var(--color-border)] px-4 py-3 text-sm text-[var(--color-muted)]">
                    {photo.alt}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
