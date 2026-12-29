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
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="font-display text-[clamp(30px,6vw,48px)] font-semibold text-[var(--color-primary)]">
        Gallery
      </h1>
      <p className="mt-2 text-base text-[var(--color-muted)]">
        Plates, copperware, and moments from {restaurant.name}.
      </p>

      {photos.length === 0 ? (
        <div className="mt-8 rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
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
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo) => {
            const img = resolveImage(photo.publicId);
            if (!img) return null;
            return (
              <figure
                key={photo.publicId}
                className="overflow-hidden rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)]"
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
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="px-4 py-3 text-sm text-[var(--color-muted)]">
                  {photo.alt}
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
    </div>
  );
}
