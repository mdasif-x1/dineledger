import type { Metadata } from "next";
import { getIstDayOfWeek } from "@/lib/time";
import { requireSiteContext } from "@/platform/siteContext";
import { ClockIcon, MapPinIcon, MessageIcon, PhoneIcon, StarIcon } from "@/ui/SiteIcons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Visit & hours",
};

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export default async function VisitPage() {
  const { restaurant, openStatus } = await requireSiteContext();
  const todayIst = getIstDayOfWeek();
  const telHref = restaurant.content.phone
    ? `tel:${restaurant.content.phone.replace(/\s+/g, "")}`
    : null;
  const waHref = restaurant.content.whatsapp
    ? `https://wa.me/${restaurant.content.whatsapp.replace(/\D/g, "")}`
    : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="font-display text-[clamp(30px,6vw,48px)] font-semibold text-[var(--color-primary)]">
        Visit {restaurant.name}
      </h1>
      <p className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-[var(--color-muted)]">
        <ClockIcon className="h-4 w-4 text-[var(--color-primary)]" />
        <span>{openStatus.label}</span>
      </p>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <h2 className="font-display text-xl font-semibold text-[var(--color-text)]">
            Address &amp; contact
          </h2>
          <p className="mt-3 text-base text-[var(--color-text)] leading-relaxed">
            {restaurant.content.address || "Address will be updated soon."}
          </p>
          {restaurant.content.phone && (
            <p className="mt-3 text-sm text-[var(--color-muted)] tabular-nums">
              Phone: {restaurant.content.phone}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            {telHref && (
              <a
                href={telHref}
                className="press-control inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[var(--color-primary)] px-5 text-sm font-medium text-[var(--color-primary-contrast)]"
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
                className="press-control inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-5 text-sm font-medium text-[var(--color-text)]"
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
                className="press-control inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-5 text-sm font-medium text-[var(--color-text)]"
              >
                <MapPinIcon />
                <span>Open in maps</span>
              </a>
            )}
          </div>

          {restaurant.reviewUrl && (
            <div className="mt-6 border-t border-[var(--color-border)] pt-5">
              <p className="text-sm text-[var(--color-muted)]">
                Visited recently? Share an honest review with other guests.
              </p>
              <a
                href={restaurant.reviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="press-control mt-3 inline-flex min-h-12 items-center gap-2 rounded-full bg-[var(--color-accent)] px-5 text-sm font-semibold text-[var(--color-accent-contrast)]"
              >
                <StarIcon />
                <span>Leave a Google review</span>
              </a>
            </div>
          )}
        </div>

        <div className="rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <h2 className="font-display text-xl font-semibold text-[var(--color-text)]">
            Opening hours (IST)
          </h2>
          {restaurant.hours.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--color-muted)]">Hours have not been published yet.</p>
          ) : (
            <dl className="mt-3 divide-y divide-[var(--color-border)] text-sm">
              {restaurant.hours
                .slice()
                .sort((a, b) => a.day - b.day)
                .map((h) => {
                  const isToday = h.day === todayIst;
                  return (
                    <div key={h.day} className="flex items-center justify-between py-2.5">
                      <dt className={isToday ? "font-semibold text-[var(--color-primary)]" : "text-[var(--color-muted)]"}>
                        {DAY_NAMES[h.day] ?? `Day ${h.day}`}
                        {isToday ? " (Today)" : ""}
                      </dt>
                      <dd className="tabular-nums font-medium text-[var(--color-text)]">
                        {h.closed ? "Closed" : `${h.open} – ${h.close}`}
                      </dd>
                    </div>
                  );
                })}
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}
