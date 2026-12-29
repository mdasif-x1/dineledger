import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getEnv } from "./env";
import type { AuthSession } from "./guard";
import type { AppRole } from "./routeRegistry";
import { loadSessionFromRequest } from "./session";
import { normalizeHostHeader, requireTenantByHost, type ResolvedTenant } from "./tenant";

async function buildSyntheticRequest(): Promise<{ request: Request; rawHost: string }> {
  const hdrs = await headers();
  const ck = await cookies();
  const rawHost = hdrs.get("x-forwarded-host") ?? hdrs.get("host") ?? "localhost";
  const cookieHeader = ck
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  const proto = hdrs.get("x-forwarded-proto") ?? "http";
  const req = new Request(`${proto}://${rawHost}/`, {
    method: "GET",
    headers: {
      host: rawHost,
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
    },
  });
  return { request: req, rawHost };
}

export async function getPageTenant(): Promise<ResolvedTenant> {
  const { rawHost } = await buildSyntheticRequest();
  return requireTenantByHost(rawHost);
}

export async function getOptionalPageSession(): Promise<{
  tenant: ResolvedTenant;
  session: AuthSession | null;
}> {
  const { request, rawHost } = await buildSyntheticRequest();
  const tenant = await requireTenantByHost(rawHost);
  const session = await loadSessionFromRequest(request);
  if (session && session.restaurantId !== tenant.id) {
    return { tenant, session: null };
  }
  return { tenant, session };
}

export async function requirePageSession(options: {
  roles: readonly AppRole[];
  loginPath: string;
  changeSecretPath?: string;
  allowWhenMustChangeSecret?: boolean;
}): Promise<{ tenant: ResolvedTenant; session: AuthSession }> {
  const { tenant, session } = await getOptionalPageSession();
  if (!session || !options.roles.includes(session.role)) {
    redirect(options.loginPath);
  }
  if (
    session.mustChangeSecret &&
    !options.allowWhenMustChangeSecret &&
    options.changeSecretPath
  ) {
    redirect(options.changeSecretPath);
  }
  return { tenant, session };
}

export async function requirePlatformAdminPageSession(options?: {
  redirectToLogin?: boolean;
}): Promise<{ session: AuthSession | null; isPlatformHost: boolean }> {
  const { request, rawHost } = await buildSyntheticRequest();
  const reqHost = normalizeHostHeader(rawHost);
  const configured = normalizeHostHeader(getEnv().PLATFORM_DOMAIN);
  const isPlatformHost = Boolean(reqHost && configured && reqHost === configured);
  if (!isPlatformHost) {
    return { session: null, isPlatformHost: false };
  }
  const session = await loadSessionFromRequest(request);
  const validAdmin =
    session && session.role === "platform_admin" && session.restaurantId === null ? session : null;
  if (!validAdmin && options?.redirectToLogin) {
    redirect("/admin/login");
  }
  return { session: validAdmin, isPlatformHost: true };
}
