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
    <div>
      <section className="bg-gradient-to-br from-[#881337] via-[#7f1d1d] to-[#581c1c] py-12 sm:py-16 text-white">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#fbbf24]">Hospitality</p>
          <h1 className="font-display mt-1.5 text-[clamp(44px,8vw,72px)] uppercase leading-[0.95] text-white">
            Visit {restaurant.name}
          </h1>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-black/30 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white">
            <ClockIcon className="h-3.5 w-3.5 text-[#fbbf24]" />
            <span>{openStatus.label}</span>
          </p>
        </div>
      </section>

      <div className="bg-[#faf6ef] py-10 sm:py-14">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-3xl bg-gradient-to-br from-[#7f1d1d] via-[#991b1b] to-[#4a1815] p-7 text-white ring-1 ring-[#fbbf24]/35 shadow-[0_18px_45px_rgba(127,29,29,0.22)]">
              <h2 className="font-display text-3xl uppercase text-[#fbbf24]">
                Address &amp; contact
              </h2>
              <p className="mt-3 text-base text-white/95 leading-relaxed">
                {restaurant.content.address || "Address will be updated soon."}
              </p>
              {restaurant.content.phone && (
                <p className="mt-3 text-sm text-[#fbbf24] font-semibold tabular-nums">
                  Phone: {restaurant.content.phone}
                </p>
              )}

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                {telHref && (
                  <a
                    href={telHref}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#fbbf24] px-5 text-xs font-bold uppercase tracking-wider text-[#0f172a] shadow hover:bg-white transition"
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
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/20 transition"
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
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/20 transition"
                  >
                    <MapPinIcon />
                    <span>Open in maps</span>
                  </a>
                )}
              </div>

              {restaurant.reviewUrl && (
                <div className="mt-6 border-t border-white/15 pt-5">
                  <p className="text-sm text-white/80">
                    Visited recently? Share an honest review with other guests.
                  </p>
                  <a
                    href={restaurant.reviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-xs font-bold uppercase tracking-wider text-[#7f1d1d] hover:bg-[#fbbf24] transition"
                  >
                    <StarIcon />
                    <span>Leave a Google review</span>
                  </a>
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#e5dccb] bg-white p-7 shadow-[0_12px_32px_rgba(15,23,42,0.08)]">
              <h2 className="font-display text-3xl uppercase text-[#7f1d1d]">
                Opening hours (IST)
              </h2>
              {restaurant.hours.length === 0 ? (
                <p className="mt-3 text-sm text-[#64748b]">Hours have not been published yet.</p>
              ) : (
                <dl className="mt-4 divide-y divide-[#f1f5f9] text-sm">
                  {restaurant.hours
                    .slice()
                    .sort((a, b) => a.day - b.day)
                    .map((h) => {
                      const isToday = h.day === todayIst;
                      return (
                        <div key={h.day} className="flex items-center justify-between py-2.5">
                          <dt className={isToday ? "font-bold text-[#991b1b]" : "text-[#64748b]"}>
                            {DAY_NAMES[h.day] ?? `Day ${h.day}`}
                            {isToday ? " (Today)" : ""}
                          </dt>
                          <dd className="tabular-nums font-semibold text-[#0f172a]">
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
      </div>
    </div>
  );
}
