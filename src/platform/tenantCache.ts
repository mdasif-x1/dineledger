// Leaf cache module for resolved tenants so restaurant/service.ts can
// invalidate entries without a circular dependency on platform/tenant.ts.

export interface ResolvedTenant {
  id: string;
  name: string;
  domains: string[];
  status: "active" | "suspended";
  isSampleDemo: boolean;
  paidUntil: Date;
  graceDays: number;
  suspendedAt: Date | null;
}

interface CacheEntry {
  tenant: ResolvedTenant | null;
  expiresAt: number;
}

const TENANT_TTL_MS = 60_000; // TRD §4: 60 s in-memory cache
const NEGATIVE_TTL_MS = 10_000;
const MAX_CACHE_ENTRIES = 500;
const HOST_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

const hostCache = new Map<string, CacheEntry>();

export function normalizeHostHeader(rawHost: string | null | undefined): string | null {
  if (!rawHost) return null;
  const trimmed = rawHost.trim().toLowerCase();
  if (trimmed.length === 0 || trimmed.length > 260) return null;
  if (/[\s/@\\?#]/.test(trimmed)) return null;

  let hostname = trimmed;
  if (hostname.startsWith("[")) {
    const closeIdx = hostname.indexOf("]");
    if (closeIdx === -1) return null;
    hostname = hostname.slice(0, closeIdx + 1);
  } else {
    const colonIdx = hostname.indexOf(":");
    if (colonIdx !== -1) {
      const port = hostname.slice(colonIdx + 1);
      if (!/^\d{1,5}$/.test(port)) return null;
      hostname = hostname.slice(0, colonIdx);
    }
  }

  if (!HOST_PATTERN.test(hostname)) return null;
  return hostname;
}

export function getCachedTenant(host: string, now: number = Date.now()): { hit: true; tenant: ResolvedTenant | null } | { hit: false } {
  const cached = hostCache.get(host);
  if (!cached) return { hit: false };
  if (cached.expiresAt <= now) {
    hostCache.delete(host);
    return { hit: false };
  }
  return { hit: true, tenant: cached.tenant };
}

export function setCachedTenant(host: string, tenant: ResolvedTenant | null, now: number = Date.now()): void {
  if (hostCache.has(host)) {
    hostCache.delete(host);
  } else if (hostCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = hostCache.keys().next().value;
    if (oldestKey !== undefined) hostCache.delete(oldestKey);
  }
  hostCache.set(host, {
    tenant,
    expiresAt: now + (tenant ? TENANT_TTL_MS : NEGATIVE_TTL_MS),
  });
}

export function invalidateTenantCache(domains?: readonly string[]): void {
  if (!domains || domains.length === 0) {
    hostCache.clear();
    return;
  }
  for (const domain of domains) {
    const normalized = normalizeHostHeader(domain);
    if (normalized) hostCache.delete(normalized);
  }
}

export function getTenantCacheSize(): number {
  return hostCache.size;
}
