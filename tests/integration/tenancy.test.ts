import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { z } from "zod";
import { NextResponse } from "next/server";
import { connectDb, disconnectDb } from "@/platform/db";
import { resetEnvCacheForTests } from "@/platform/env";
import { withGuard, withPlatformGuard, type AuthSession } from "@/platform/guard";
import { getClientIp, resetRateLimiterCacheForTests } from "@/platform/ratelimit";
import { ROUTE_REGISTRY } from "@/platform/routeRegistry";
import { invalidateTenantCache, normalizeHostHeader, resolveTenantByHost } from "@/platform/tenant";
import { tenantPlugin } from "@/platform/tenantPlugin";
import { createRestaurant, syncRestaurantIndexes, updateSiteSettings } from "@/modules/restaurant";
import { getRestaurantModel } from "@/modules/restaurant/model";
import { startTestMongo, type TestMongoHandle } from "../helpers/mongo";

let mongoHandle: TestMongoHandle;

const scopedNoteSchema = new Schema({
  restaurantId: { type: Schema.Types.ObjectId, required: true, index: true },
  title: { type: String, required: true },
});
scopedNoteSchema.plugin(tenantPlugin);
type ScopedNoteDoc = InferSchemaType<typeof scopedNoteSchema>;

function getScopedNoteModel() {
  return (
    (mongoose.models.T2ScopedNote as mongoose.Model<ScopedNoteDoc> | undefined) ??
    mongoose.model<ScopedNoteDoc>("T2ScopedNote", scopedNoteSchema)
  );
}

function collectApiV1Routes(dir: string, prefix = ""): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const routes: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      routes.push(...collectApiV1Routes(full, `${prefix}/${entry.name}`));
    } else if (entry.name === "route.ts") {
      routes.push(prefix || "/");
    }
  }
  return routes;
}

describe("T2: multi-tenancy, plugin, guard, and route registry", () => {
  beforeAll(async () => {
    mongoHandle = await startTestMongo("t2_tenancy_test");
    process.env.APP_ENV = "local";
    process.env.LOG_LEVEL = "silent";
    process.env.MONGODB_URI = mongoHandle.uri;
    process.env.AUTH_SECRET = "0123456789abcdef0123456789abcdef";
    process.env.PLATFORM_DOMAIN = "admin.localhost:3000";
    resetEnvCacheForTests();
    resetRateLimiterCacheForTests();

    const instance = await connectDb();
    await instance.connection.dropDatabase();
    await syncRestaurantIndexes();
  });

  beforeEach(async () => {
    invalidateTenantCache();
    resetRateLimiterCacheForTests();
    const instance = await connectDb();
    await getRestaurantModel().deleteMany({});
    await getScopedNoteModel().deleteMany({ restaurantId: { $in: [] } }).catch(() => undefined);
    await instance.connection.db?.collection("T2ScopedNote").deleteMany({}).catch(() => undefined);
    await instance.connection.db?.collection("rateLimits").deleteMany({}).catch(() => undefined);
  });

  afterAll(async () => {
    const instance = await connectDb();
    await instance.connection.dropDatabase();
    await disconnectDb();
    if (mongoHandle) await mongoHandle.stop();
  });

  it("enforces tenantPlugin against missing restaurantId, operator bypass, estimatedDocumentCount, and un-matched aggregation", async () => {
    const Note = getScopedNoteModel();
    const tenantA = new mongoose.Types.ObjectId();
    const tenantB = new mongoose.Types.ObjectId();
    await Note.create([
      { restaurantId: tenantA, title: "A secret" },
      { restaurantId: tenantB, title: "B secret" },
    ]);

    await expect(Note.find({})).rejects.toThrow(/missing restaurantId/);
    await expect(Note.findOne({ title: "A secret" })).rejects.toThrow(/missing restaurantId/);
    await expect(Note.countDocuments({})).rejects.toThrow(/missing restaurantId/);
    await expect(Note.updateOne({}, { $set: { title: "x" } })).rejects.toThrow(/missing restaurantId/);
    await expect(Note.deleteMany({})).rejects.toThrow(/missing restaurantId/);
    await expect(Note.estimatedDocumentCount()).rejects.toThrow(/estimatedDocumentCount/);

    // Operator bypass attempts must throw.
    await expect(
      Note.find({ restaurantId: { $ne: tenantA } as unknown as mongoose.Types.ObjectId }),
    ).rejects.toThrow(/concrete ObjectId/);
    await expect(
      Note.find({ restaurantId: { $exists: true } as unknown as mongoose.Types.ObjectId }),
    ).rejects.toThrow(/concrete ObjectId/);

    // Aggregation without initial $match.restaurantId must throw.
    await expect(Note.aggregate([{ $group: { _id: "$title" } }])).rejects.toThrow(/aggregate/);

    // Properly scoped query & aggregation return only tenantA data.
    const rowsA = await Note.find({ restaurantId: tenantA }).lean();
    expect(rowsA).toHaveLength(1);
    expect(rowsA[0]?.title).toBe("A secret");

    const aggA = await Note.aggregate([
      { $match: { restaurantId: tenantA } },
      { $project: { _id: 0, title: 1 } },
    ]);
    expect(aggA).toEqual([{ title: "A secret" }]);
  });

  it("normalizes hosts, caches lookups, and keeps suspended restaurants resolvable", async () => {
    expect(normalizeHostHeader("DEMO.LOCALHOST:3000")).toBe("demo.localhost");
    expect(normalizeHostHeader("bad host/path")).toBeNull();
    expect(normalizeHostHeader("evil.com@demo.localhost")).toBeNull();

    const paidUntil = new Date(Date.now() + 30 * 86_400_000);
    const created = await createRestaurant({
      name: "Tamra",
      tagline: "Modern Indian Kitchen",
      isSampleDemo: true,
      domains: ["demo.localhost"],
      plan: "pilot",
      paidUntil,
      graceDays: 7,
    });

    const first = await resolveTenantByHost("DEMO.LOCALHOST:3000");
    expect(first?.id).toBe(created.id);
    expect(first?.status).toBe("active");

    // Suspend directly in DB; cache serves old active status until invalidated.
    await getRestaurantModel().updateOne(
      { _id: new mongoose.Types.ObjectId(created.id) },
      { $set: { status: "suspended", suspendedAt: new Date() } },
    );
    const cachedStillActive = await resolveTenantByHost("demo.localhost:3000");
    expect(cachedStillActive?.status).toBe("active");

    invalidateTenantCache(["demo.localhost"]);
    const resolvedSuspended = await resolveTenantByHost("demo.localhost:3000");
    expect(resolvedSuspended?.id).toBe(created.id);
    expect(resolvedSuspended?.status).toBe("suspended");
  });

  it("enforces server-side WCAG 4.5:1 contrast check when updating site theme", async () => {
    const paidUntil = new Date(Date.now() + 30 * 86_400_000);
    const created = await createRestaurant({
      name: "Tamra",
      tagline: "",
      isSampleDemo: true,
      domains: ["theme.localhost"],
      plan: "pilot",
      paidUntil,
      graceDays: 7,
    });

    await expect(
      updateSiteSettings(created.id, {
        theme: { preset: "editorial", primary: "#E5E5E5", accent: "#F2B705" },
      }),
    ).rejects.toThrow(/Invalid site settings/);

    const updated = await updateSiteSettings(created.id, {
      theme: { preset: "editorial", primary: "#8E1230", accent: "#F2B705" },
    });
    expect(updated.theme.primary).toBe("#8E1230");
  });

  it("runs the 9-step guard pipeline: host, CSRF/Origin, JSON, 100KB, session isolation, role, suspension, rate limit", async () => {
    const paidUntil = new Date(Date.now() + 30 * 86_400_000);
    const tenantA = await createRestaurant({
      name: "Tamra",
      tagline: "",
      isSampleDemo: true,
      domains: ["a.localhost"],
      plan: "pilot",
      paidUntil,
      graceDays: 7,
    });
    const tenantB = await createRestaurant({
      name: "Other Kitchen",
      tagline: "",
      isSampleDemo: false,
      domains: ["b.localhost"],
      plan: "pilot",
      paidUntil,
      graceDays: 7,
    });

    let activeSession: AuthSession | null = null;
    const echoHandler = withGuard(
      {
        roles: ["staff", "owner"],
        bodySchema: z.strictObject({ note: z.string().min(1).max(200) }),
        sessionLoader: async () => activeSession,
        rateLimit: { name: "t2_test_write", points: 2, durationSeconds: 60 },
        rateLimitKeyBy: "user",
      },
      async (ctx) => NextResponse.json({ restaurantId: ctx.restaurantId, note: ctx.body.note }, { status: 200 }),
    );

    const makeReq = (opts: {
      host?: string;
      origin?: string;
      contentType?: string;
      body?: string;
      reqId?: string;
    }) =>
      new Request("http://a.localhost:3000/api/v1/echo", {
        method: "POST",
        headers: {
          host: opts.host ?? "a.localhost:3000",
          ...(opts.origin !== "NONE" ? { origin: opts.origin ?? "http://a.localhost:3000" } : {}),
          "content-type": opts.contentType ?? "application/json",
          ...(opts.reqId ? { "x-request-id": opts.reqId } : {}),
        },
        body: opts.body ?? JSON.stringify({ note: "ok" }),
      });

    // Unknown host -> 404 with echoed request id
    const rUnknown = await echoHandler(makeReq({ host: "unknown.localhost:3000", reqId: "req_unknown_1" }));
    expect(rUnknown.status).toBe(404);
    expect(rUnknown.headers.get("x-request-id")).toBe("req_unknown_1");

    // Non-JSON write -> 400
    const rType = await echoHandler(makeReq({ contentType: "text/plain" }));
    expect(rType.status).toBe(400);

    // Bad Origin -> 403
    const rOrigin = await echoHandler(makeReq({ origin: "http://evil.localhost:3000" }));
    expect(rOrigin.status).toBe(403);

    // Unauthenticated -> 401
    activeSession = null;
    const rUnauth = await echoHandler(makeReq({}));
    expect(rUnauth.status).toBe(401);

    // Cross-tenant session -> 403
    activeSession = { userId: "u-b", restaurantId: tenantB.id, role: "owner", mustChangeSecret: false };
    const rCross = await echoHandler(makeReq({}));
    expect(rCross.status).toBe(403);

    // Wrong role (customer hitting staff/owner route) -> 403
    activeSession = { userId: "u-c", restaurantId: tenantA.id, role: "customer", mustChangeSecret: false };
    const rRole = await echoHandler(makeReq({}));
    expect(rRole.status).toBe(403);

    // mustChangeSecret blocks regular routes -> 403
    activeSession = { userId: "u-s", restaurantId: tenantA.id, role: "staff", mustChangeSecret: true };
    const rMust = await echoHandler(makeReq({}));
    expect(rMust.status).toBe(403);

    // Oversized body (>100 KB) -> 400
    activeSession = { userId: "u-s", restaurantId: tenantA.id, role: "staff", mustChangeSecret: false };
    const rBig = await echoHandler(makeReq({ body: JSON.stringify({ note: "x".repeat(105 * 1024) }) }));
    expect(rBig.status).toBe(400);

    // Extra unexpected field rejected by strictObject -> 400
    const rExtra = await echoHandler(makeReq({ body: JSON.stringify({ note: "hi", role: "owner" }) }));
    expect(rExtra.status).toBe(400);

    // Valid requests from a fresh staff user succeed until rate limit (points = 2) -> 3rd gets 429 + Retry-After
    activeSession = { userId: "u-ok", restaurantId: tenantA.id, role: "staff", mustChangeSecret: false };
    const rOk1 = await echoHandler(makeReq({}));
    const rOk2 = await echoHandler(makeReq({}));
    const rLimited = await echoHandler(makeReq({}));
    expect(rOk1.status).toBe(200);
    expect(rOk1.headers.get("cache-control")).toBe("no-store");
    expect(rOk2.status).toBe(200);
    expect(rLimited.status).toBe(429);
    expect(Number(rLimited.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);

    // Suspended tenant blocks regular writes with SUSPENDED (403)
    await getRestaurantModel().updateOne(
      { _id: new mongoose.Types.ObjectId(tenantA.id) },
      { $set: { status: "suspended", suspendedAt: new Date() } },
    );
    invalidateTenantCache(["a.localhost"]);
    const rSusp = await echoHandler(makeReq({}));
    expect(rSusp.status).toBe(403);
    const suspJson = (await rSusp.json()) as { error: { code: string } };
    expect(suspJson.error.code).toBe("SUSPENDED");

    // Client IP helper prefers rightmost proxy hop
    const ipReq = new Request("http://a.localhost:3000", {
      headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.55" },
    });
    expect(getClientIp(ipReq)).toBe("203.0.113.55");
  });

  it("restricts platform guard strictly to PLATFORM_DOMAIN and platform_admin role", async () => {
    let session: AuthSession | null = {
      userId: "admin-1",
      restaurantId: null,
      role: "platform_admin",
      mustChangeSecret: false,
    };
    const handler = withPlatformGuard(
      { sessionLoader: async () => session },
      async () => NextResponse.json({ ok: true }),
    );

    const tenantHostRes = await handler(
      new Request("http://demo.localhost:3000/api/v1/admin/test", {
        headers: { host: "demo.localhost:3000" },
      }),
    );
    expect(tenantHostRes.status).toBe(404);

    session = { userId: "owner-1", restaurantId: "676f1234567890abcdef1234", role: "owner", mustChangeSecret: false };
    const nonAdminRes = await handler(
      new Request("http://admin.localhost:3000/api/v1/admin/test", {
        headers: { host: "admin.localhost:3000" },
      }),
    );
    expect(nonAdminRes.status).toBe(403);

    session = { userId: "admin-1", restaurantId: null, role: "platform_admin", mustChangeSecret: false };
    const okRes = await handler(
      new Request("http://admin.localhost:3000/api/v1/admin/test", {
        headers: { host: "admin.localhost:3000" },
      }),
    );
    expect(okRes.status).toBe(200);
  });

  it("verifies every /api/v1 route file on disk is declared in ROUTE_REGISTRY", () => {
    const apiV1Dir = path.resolve(process.cwd(), "src", "app", "api", "v1");
    const diskRoutes = collectApiV1Routes(apiV1Dir);
    const registeredPaths = new Set(ROUTE_REGISTRY.map((r) => r.path));
    const missing = diskRoutes.filter((p) => !registeredPaths.has(p));
    expect(missing, `Unregistered /api/v1 routes: ${missing.join(", ")}`).toEqual([]);
  });
});
