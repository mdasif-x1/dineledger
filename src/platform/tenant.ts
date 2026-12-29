import { getRestaurantByDomain } from "@/modules/restaurant";
import { AppError } from "./errors";
import {
  getCachedTenant,
  invalidateTenantCache,
  normalizeHostHeader,
  setCachedTenant,
  type ResolvedTenant,
} from "./tenantCache";

export { invalidateTenantCache, normalizeHostHeader, type ResolvedTenant };

/**
 * Resolves a tenant from the request Host header.
 * Suspended restaurants ARE returned (not 404) so the guard can respond with
 * SUSPENDED on writes and owners/customers keep read/export access (TRD §15).
 */
export async function resolveTenantByHost(
  rawHost: string | null | undefined,
  options?: { bypassCache?: boolean },
): Promise<ResolvedTenant | null> {
  const host = normalizeHostHeader(rawHost);
  if (!host) return null;

  if (!options?.bypassCache) {
    const cached = getCachedTenant(host);
    if (cached.hit) return cached.tenant;
  }

  const found = await getRestaurantByDomain(host);
  const tenant: ResolvedTenant | null = found
    ? {
        id: found.id,
        name: found.name,
        domains: found.domains,
        status: found.status,
        isSampleDemo: found.isSampleDemo,
        paidUntil: found.paidUntil,
        graceDays: found.graceDays,
        suspendedAt: found.suspendedAt,
      }
    : null;

  setCachedTenant(host, tenant);
  return tenant;
}

export async function requireTenantByHost(rawHost: string | null | undefined): Promise<ResolvedTenant> {
  const tenant = await resolveTenantByHost(rawHost);
  if (!tenant) {
    throw new AppError("NOT_FOUND", "Restaurant not found for this host.");
  }
  return tenant;
}
