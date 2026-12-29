import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { pickReadableTextColor } from "@/lib/contrast";
import { getOpenStatus, type OpenStatus } from "@/lib/time";
import { getRestaurantForTenant, type RestaurantRecord } from "@/modules/restaurant";
import { resolveTenantByHost } from "./tenant";

export interface SiteContext {
  restaurant: RestaurantRecord;
  origin: string;
  openStatus: OpenStatus;
  themeStyle: Record<string, string>;
}

/**
 * Loads the active restaurant dynamically from the incoming Host header.
 * Never hard-codes a restaurant name or theme (fixes Mezora handoff gap #1).
 * Note: suspended restaurants still resolve so public info & customer rewards stay readable (TRD §15).
 */
export async function getSiteContextOrNull(): Promise<SiteContext | null> {
  const hdrs = await headers();
  const rawHost = hdrs.get("x-forwarded-host") ?? hdrs.get("host");
  const tenant = await resolveTenantByHost(rawHost);
  if (!tenant) return null;

  const restaurant = await getRestaurantForTenant(tenant.id);
  const proto = hdrs.get("x-forwarded-proto") ?? (process.env.APP_ENV === "local" ? "http" : "https");
  const originHost = rawHost?.trim() || restaurant.domains[0] || "localhost";
  const origin = `${proto}://${originHost}`;

  const primaryContrast = pickReadableTextColor(restaurant.theme.primary);
  const accentContrast = pickReadableTextColor(restaurant.theme.accent);

  return {
    restaurant,
    origin,
    openStatus: getOpenStatus(restaurant.hours),
    themeStyle: {
      "--color-primary": restaurant.theme.primary,
      "--color-primary-contrast": primaryContrast,
      "--color-accent": restaurant.theme.accent,
      "--color-accent-contrast": accentContrast,
    },
  };
}

export async function requireSiteContext(): Promise<SiteContext> {
  const ctx = await getSiteContextOrNull();
  if (!ctx) notFound();
  return ctx;
}
