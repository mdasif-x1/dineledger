import type { MetadataRoute } from "next";
import { getSiteContextOrNull } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

// Full tenant-domain sitemap URLs (never relative paths — fixes Mezora handoff gap #1).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ctx = await getSiteContextOrNull();
  if (!ctx) return [];
  const { origin, restaurant } = ctx;
  const routes = ["/", "/menu", "/about", "/visit", "/privacy", "/terms"];
  if (restaurant.sections.gallery && restaurant.gallery.length > 0) {
    routes.push("/gallery");
  }
  return routes.map((route) => ({
    url: `${origin}${route}`,
    changeFrequency: route === "/menu" ? "daily" : "weekly",
    priority: route === "/" ? 1 : route === "/menu" ? 0.9 : 0.6,
  }));
}
