import type { MetadataRoute } from "next";
import { getSiteContextOrNull } from "@/platform/siteContext";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const ctx = await getSiteContextOrNull();
  const base = ctx?.origin;
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/menu", "/gallery", "/about", "/visit", "/privacy", "/terms"],
      disallow: ["/api/", "/staff/", "/owner/", "/admin/", "/rewards/"],
    },
    ...(base ? { sitemap: `${base}/sitemap.xml` } : {}),
  };
}
