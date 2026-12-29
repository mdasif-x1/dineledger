import { getRestaurantForTenant } from "@/modules/restaurant";
import { requirePageSession } from "@/platform/pageAuth";
import { OwnerSiteClient } from "@/ui/OwnerSiteClient";

export const dynamic = "force-dynamic";

export default async function OwnerSitePage() {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const r = await getRestaurantForTenant(tenant.id);
  if (!r) return null;

  const hoursMap = new Map(r.hours.map((h) => [h.day, h]));
  const fullHours = [0, 1, 2, 3, 4, 5, 6].map((day) => {
    const h = hoursMap.get(day);
    return { day, open: h?.open ?? "12:00", close: h?.close ?? "23:00", closed: h?.closed ?? false };
  });

  return (
    <OwnerSiteClient
      initial={{
        name: r.name,
        tagline: r.tagline,
        theme: {
          preset: (r.theme.preset as "editorial" | "minimal" | "spice") ?? "editorial",
          primary: r.theme.primary,
          accent: r.theme.accent,
        },
        sections: {
          offers: r.sections.offers,
          categories: r.sections.categories,
          featured: r.sections.featured,
          story: r.sections.story,
          gallery: r.sections.gallery,
        },
        content: {
          story: r.content.story,
          address: r.content.address,
          mapUrl: r.content.mapUrl,
          phone: r.content.phone,
          whatsapp: r.content.whatsapp,
        },
        hours: fullHours,
        offers: r.offers.map((o) => ({
          title: o.title,
          text: o.text,
          startsOn: o.startsOn ?? "",
          endsOn: o.endsOn ?? "",
        })),
        reviewUrl: r.reviewUrl,
      }}
    />
  );
}
