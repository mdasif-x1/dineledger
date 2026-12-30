import { NextResponse } from "next/server";
import type { z } from "zod";
import { getEnv } from "./env";
import { AppError, toErrorResponse } from "./errors";
import { reportErrorToSentry } from "./sentry";
import { logger } from "./logger";
import { enforceRateLimit, getClientIp, type RateLimitRule } from "./ratelimit";
import type { AppRole } from "./routeRegistry";
import { normalizeHostHeader, requireTenantByHost, type ResolvedTenant } from "./tenant";

export const MAX_BODY_BYTES = 100 * 1024; // TRD §6: 100 KB body limit
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface AuthSession {
  userId: string;
  restaurantId: string | null; // null only for platform_admin
  role: AppRole;
  mustChangeSecret: boolean;
}

export type SessionLoader = (request: Request) => Promise<AuthSession | null>;

// Default stub until T3 wires Better Auth session resolution.
let defaultSessionLoader: SessionLoader = async () => null;

export function setSessionLoader(loader: SessionLoader): void {
  defaultSessionLoader = loader;
}

export interface GuardContext<TBody = undefined, TQuery = undefined> {
  requestId: string;
  tenant: ResolvedTenant;
  restaurantId: string;
  userId: string | null;
  role: AppRole | null;
  body: TBody;
  query: TQuery;
  params: Record<string, string>;
  request: Request;
}

export interface GuardOptions<
  TBodySchema extends z.ZodTypeAny | undefined = undefined,
  TQuerySchema extends z.ZodTypeAny | undefined = undefined,
> {
  public?: boolean;
  roles?: readonly AppRole[];
  allowWhenMustChangeSecret?: boolean;
  allowWhenSuspended?: boolean;
  rateLimit?: RateLimitRule;
  rateLimitKeyBy?: "ip" | "user";
  bodySchema?: TBodySchema;
  querySchema?: TQuerySchema;
  sessionLoader?: SessionLoader;
  cacheControl?: string;
}

type InferOrUndefined<T extends z.ZodTypeAny | undefined> = T extends z.ZodTypeAny
  ? z.infer<T>
  : undefined;

function extractRequestId(request: Request): string {
  const incoming = request.headers.get("x-request-id");
  if (incoming && /^[A-Za-z0-9_-]{8,64}$/.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

function assertWriteCsrfHeaders(request: Request, rawHost: string): void {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    throw new AppError("VALIDATION", "Content-Type must be application/json.");
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    throw new AppError("FORBIDDEN", "Missing Origin header.");
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new AppError("FORBIDDEN", "Invalid Origin header.");
  }

  // Match exact host (including port if present in local dev like demo.localhost:3000).
  const expectedHost = rawHost.trim().toLowerCase();
  if (parsedOrigin.host.toLowerCase() !== expectedHost) {
    throw new AppError("FORBIDDEN", "Origin does not match request host.");
  }
}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const parsedLen = Number(contentLength);
    if (Number.isFinite(parsedLen) && parsedLen > MAX_BODY_BYTES) {
      throw new AppError("VALIDATION", "Request body exceeds 100 KB limit.");
    }
  }

  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
    throw new AppError("VALIDATION", "Request body exceeds 100 KB limit.");
  }
  if (text.trim().length === 0) {
    return {};
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError("VALIDATION", "Invalid JSON body.");
  }
}

function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

function attachStandardHeaders(response: Response, requestId: string, cacheControl: string): Response {
  response.headers.set("x-request-id", requestId);
  if (!response.headers.has("Cache-Control")) {
    response.headers.set("Cache-Control", cacheControl);
  }
  return response;
}

function errorToNextResponse(err: unknown, requestId: string): NextResponse {
  if (!(err instanceof AppError)) {
    reportErrorToSentry(err, { requestId });
  }
  const mapped = toErrorResponse(err, requestId);
  const res = NextResponse.json(mapped.body, {
    status: mapped.status,
    headers: {
      "x-request-id": requestId,
      "Cache-Control": "no-store",
      ...(mapped.retryAfter ? { "Retry-After": String(mapped.retryAfter) } : {}),
    },
  });
  return res;
}

/**
 * 9-step request guard wrapping every tenant /api/v1 route handler (TRD §4):
 * 1. requestId  2. host -> tenant  3. CSRF/JSON/size on writes  4. session & tenant match
 * 5. role check  6. suspension gate  7. rate limit  8. strict Zod parse  9. handler & envelope
 */
export function withGuard<
  TBodySchema extends z.ZodTypeAny | undefined = undefined,
  TQuerySchema extends z.ZodTypeAny | undefined = undefined,
>(
  options: GuardOptions<TBodySchema, TQuerySchema>,
  handler: (
    ctx: GuardContext<InferOrUndefined<TBodySchema>, InferOrUndefined<TQuerySchema>>,
  ) => Promise<Response>,
) {
  return async (
    request: Request,
    routeCtx?: { params?: Promise<Record<string, string>> },
  ): Promise<Response> => {
    const startedAt = Date.now();
    const requestId = extractRequestId(request);
    let logTenantId: string | undefined;
    let status = 500;

    try {
      const params = routeCtx?.params ? await routeCtx.params : {};
      const rawHost = request.headers.get("host");
      if (!rawHost) {
        throw new AppError("NOT_FOUND", "Missing Host header.");
      }

      // 2. Resolve tenant from Host (suspended tenants still resolve!).
      const tenant = await requireTenantByHost(rawHost);
      logTenantId = tenant.id;

      // 3. Enforce JSON + Origin match on writes.
      const isWrite = WRITE_METHODS.has(request.method.toUpperCase());
      if (isWrite) {
        assertWriteCsrfHeaders(request, rawHost);
      }

      // 4. Session check unless route is explicitly declared public.
      let session: AuthSession | null = null;
      if (!options.public) {
        const loader = options.sessionLoader ?? defaultSessionLoader;
        session = await loader(request);
        if (!session) {
          throw new AppError("UNAUTHENTICATED", "Authentication required.");
        }
        if (session.restaurantId !== tenant.id) {
          throw new AppError("FORBIDDEN", "Session does not belong to this restaurant.");
        }
        if (session.mustChangeSecret && !options.allowWhenMustChangeSecret) {
          throw new AppError("FORBIDDEN", "You must change your temporary PIN or password first.");
        }

        // 5. Role check (deny by default).
        if (!options.roles || options.roles.length === 0 || !options.roles.includes(session.role)) {
          throw new AppError("FORBIDDEN", "You do not have permission for this action.");
        }
      }

      // 6. Suspension check (TRD §15): writes blocked unless explicitly allowed.
      if (tenant.status === "suspended" && isWrite && !options.allowWhenSuspended) {
        throw new AppError(
          "SUSPENDED",
          "This restaurant account is suspended. Changes are temporarily paused.",
        );
      }

      // 7. Rate limit scoped by restaurantId + actor/IP (TRD §4 & §9).
      if (options.rateLimit) {
        const actorKey =
          options.rateLimitKeyBy === "user" && session
            ? `u:${session.userId}`
            : `ip:${getClientIp(request)}`;
        await enforceRateLimit(options.rateLimit, `${tenant.id}:${actorKey}`);
      }

      // 8. Parse query and body with strict Zod schemas.
      let parsedQuery = undefined as InferOrUndefined<TQuerySchema>;
      if (options.querySchema) {
        const url = new URL(request.url);
        const rawQuery = Object.fromEntries(url.searchParams.entries());
        const qResult = options.querySchema.safeParse(rawQuery);
        if (!qResult.success) {
          throw new AppError("VALIDATION", "Invalid query parameters.", {
            fields: zodFieldErrors(qResult.error),
          });
        }
        parsedQuery = qResult.data as InferOrUndefined<TQuerySchema>;
      }

      let parsedBody = undefined as InferOrUndefined<TBodySchema>;
      if (isWrite && options.bodySchema) {
        const rawBody = await readJsonBody(request);
        const bResult = options.bodySchema.safeParse(rawBody);
        if (!bResult.success) {
          throw new AppError("VALIDATION", "Invalid request body.", {
            fields: zodFieldErrors(bResult.error),
          });
        }
        parsedBody = bResult.data as InferOrUndefined<TBodySchema>;
      }

      // 9. Execute handler and attach standard headers.
      const res = await handler({
        requestId,
        tenant,
        restaurantId: tenant.id,
        userId: session?.userId ?? null,
        role: session?.role ?? null,
        body: parsedBody,
        query: parsedQuery,
        params,
        request,
      });

      const cacheControl = options.public
        ? (options.cacheControl ?? "public, max-age=60")
        : "no-store";
      status = res.status;
      return attachStandardHeaders(res, requestId, cacheControl);
    } catch (err) {
      const errRes = errorToNextResponse(err, requestId);
      status = errRes.status;
      if (status >= 500) {
        logger.error(
          {
            requestId,
            restaurantId: logTenantId,
            method: request.method,
            status,
            durationMs: Date.now() - startedAt,
            err: err instanceof Error ? err.message : "unknown",
          },
          "request failed",
        );
      }
      return errRes;
    } finally {
      if (status < 500) {
        logger.info(
          {
            requestId,
            restaurantId: logTenantId,
            method: request.method,
            status,
            durationMs: Date.now() - startedAt,
          },
          "request handled",
        );
      }
    }
  };
}

export interface PlatformGuardContext<TBody = undefined> {
  requestId: string;
  userId: string;
  body: TBody;
  params: Record<string, string>;
  request: Request;
}

/**
 * Separate guard for /api/v1/admin/* (TRD §4 & T3.5).
 * Accepts ONLY PLATFORM_DOMAIN and the platform_admin role.
 */
export function withPlatformGuard<TBodySchema extends z.ZodTypeAny | undefined = undefined>(
  options: {
    public?: boolean;
    bodySchema?: TBodySchema;
    sessionLoader?: SessionLoader;
    platformDomainOverride?: string;
    rateLimit?: RateLimitRule;
  },
  handler: (ctx: PlatformGuardContext<InferOrUndefined<TBodySchema>>) => Promise<Response>,
) {
  return async (
    request: Request,
    routeCtx?: { params?: Promise<Record<string, string>> },
  ): Promise<Response> => {
    const requestId = extractRequestId(request);
    try {
      const params = routeCtx?.params ? await routeCtx.params : {};
      const rawHost = request.headers.get("host");
      const reqHost = normalizeHostHeader(rawHost);
      const configuredDomain = normalizeHostHeader(
        options.platformDomainOverride ?? getEnv().PLATFORM_DOMAIN,
      );
      if (!reqHost || !configuredDomain || reqHost !== configuredDomain) {
        throw new AppError("NOT_FOUND", "Not found.");
      }

      if (WRITE_METHODS.has(request.method.toUpperCase()) && rawHost) {
        assertWriteCsrfHeaders(request, rawHost);
      }

      let userId = "";
      if (!options.public) {
        const loader = options.sessionLoader ?? defaultSessionLoader;
        const session = await loader(request);
        if (!session) throw new AppError("UNAUTHENTICATED", "Authentication required.");
        if (session.role !== "platform_admin" || session.restaurantId !== null) {
          throw new AppError("FORBIDDEN", "Platform admin access required.");
        }
        userId = session.userId;
      }

      if (options.rateLimit) {
        const key = userId ? `platform:u:${userId}` : `platform:ip:${getClientIp(request)}`;
        await enforceRateLimit(options.rateLimit, key);
      }

      let parsedBody = undefined as InferOrUndefined<TBodySchema>;
      if (WRITE_METHODS.has(request.method.toUpperCase()) && options.bodySchema) {
        const rawBody = await readJsonBody(request);
        const result = options.bodySchema.safeParse(rawBody);
        if (!result.success) {
          throw new AppError("VALIDATION", "Invalid request body.", {
            fields: zodFieldErrors(result.error),
          });
        }
        parsedBody = result.data as InferOrUndefined<TBodySchema>;
      }

      const res = await handler({ requestId, userId, body: parsedBody, params, request });
      return attachStandardHeaders(res, requestId, "no-store");
    } catch (err) {
      return errorToNextResponse(err, requestId);
    }
  };
}
