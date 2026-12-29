import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { POST as adminLogin } from "@/app/api/v1/admin/auth/login/route";
import { GET as adminListRestaurants, POST as adminCreateRestaurant } from "@/app/api/v1/admin/restaurants/route";
import { PATCH as adminPatchRestaurant } from "@/app/api/v1/admin/restaurants/[id]/route";
import { POST as adminRecordPayment } from "@/app/api/v1/admin/restaurants/[id]/payments/route";
import { POST as staffLogin } from "@/app/api/v1/auth/staff/login/route";
import { computeTotpCode } from "@/lib/totp";
import { syncRestaurantIndexes } from "@/modules/restaurant";
import { getRestaurantModel } from "@/modules/restaurant/model";
import {
  clearSuspensionResumeHooksForTests,
  provisionPlatformAdmin,
  registerSuspensionResumeHook,
} from "@/platform/admin";
import { syncAuditIndexes } from "@/platform/audit";
import { ensureAuthCollections, resetAuthCacheForTests } from "@/platform/auth";
import { getAuthStateModel, syncAuthStateIndexes } from "@/platform/authState";
import { connectDb, disconnectDb } from "@/platform/db";
import { resetEnvCacheForTests } from "@/platform/env";
import { getPlatformAuditModel, syncPlatformIndexes } from "@/platform/payments";
import { resetRateLimiterCacheForTests } from "@/platform/ratelimit";
import { invalidateTenantCache } from "@/platform/tenant";
import { startTestMongo, type TestMongoHandle } from "../helpers/mongo";

let mongoHandle: TestMongoHandle;

function extractCookiePair(res: Response): string {
  const cookies =
    typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  return (cookies[0] ?? res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

function makeReq(
  method: "GET" | "POST" | "PATCH",
  host: string,
  path: string,
  opts?: { body?: unknown; cookie?: string; ip?: string },
) {
  return new Request(`http://${host}${path}`, {
    method,
    headers: {
      host,
      ...(method !== "GET" ? { origin: `http://${host}`, "content-type": "application/json" } : {}),
      ...(opts?.cookie ? { cookie: opts.cookie } : {}),
      "x-forwarded-for": opts?.ip ?? "203.0.113.20",
    },
    ...(method !== "GET" ? { body: JSON.stringify(opts?.body ?? {}) } : {}),
  });
}

describe("T3.5: platform admin, TOTP, UTR uniqueness, and idempotent suspend/resume", () => {
  const adminHost = "admin.localhost:3000";
  const adminPhone = "9800000001";
  let adminPassword = "";
  let adminTotpSecret = "";
  let adminCookie = "";

  beforeAll(async () => {
    mongoHandle = await startTestMongo("t35_platform_admin");
    process.env.APP_ENV = "local";
    process.env.LOG_LEVEL = "silent";
    process.env.MONGODB_URI = mongoHandle.uri;
    process.env.AUTH_SECRET = "t35_secret_0123456789abcdef0123456789abcdef";
    process.env.PLATFORM_DOMAIN = adminHost;
    resetEnvCacheForTests();
    resetAuthCacheForTests();
    resetRateLimiterCacheForTests();
    invalidateTenantCache();
    clearSuspensionResumeHooksForTests();

    const instance = await connectDb();
    await instance.connection.dropDatabase();
    await ensureAuthCollections();
    await Promise.all([
      syncRestaurantIndexes(),
      syncAuditIndexes(),
      syncAuthStateIndexes(),
      syncPlatformIndexes(),
    ]);

    const admin = await provisionPlatformAdmin({
      name: "Platform Ops",
      phone: adminPhone,
    });
    adminPassword = admin.temporaryPassword;
    adminTotpSecret = admin.totpSecret;
  });

  afterAll(async () => {
    clearSuspensionResumeHooksForTests();
    const instance = await connectDb();
    await instance.connection.dropDatabase();
    await disconnectDb();
    if (mongoHandle) await mongoHandle.stop();
  });

  it("blocks admin login without valid TOTP and encrypts TOTP secret at rest", async () => {
    const authState = await getAuthStateModel().findOne({ phone: `+91${adminPhone}` }).lean();
    expect(authState?.totpSecretEnc).toBeTypeOf("string");
    expect(authState?.totpSecretEnc).not.toContain(adminTotpSecret);
    expect(authState?.totpSecretEnc).toMatch(/^v1:/);

    const badTotp = await adminLogin(
      makeReq("POST", adminHost, "/api/v1/admin/auth/login", {
        body: { phone: adminPhone, password: adminPassword, totpCode: "000000" },
      }),
    );
    expect(badTotp.status).toBe(401);

    const validCode = computeTotpCode(adminTotpSecret);
    const okRes = await adminLogin(
      makeReq("POST", adminHost, "/api/v1/admin/auth/login", {
        body: { phone: adminPhone, password: adminPassword, totpCode: validCode },
        ip: "203.0.113.21",
      }),
    );
    expect(okRes.status).toBe(200);
    adminCookie = extractCookiePair(okRes);
    expect(adminCookie.length).toBeGreaterThan(10);
  });

  it("creates restaurant + owner, blocks tenant host & non-admin access, enforces unique UTR, and extends deadlines once on resume", async () => {
    const soonDate = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const createRes = await adminCreateRestaurant(
      makeReq("POST", adminHost, "/api/v1/admin/restaurants", {
        cookie: adminCookie,
        body: {
          name: "Tamra Demo",
          tagline: "Modern Indian Kitchen",
          isSampleDemo: true,
          domains: ["TAMRA-DEMO.LOCALHOST"],
          plan: "standard",
          paidUntil: soonDate,
          graceDays: 7,
          ownerName: "Vikram",
          ownerPhone: "9811111111",
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      restaurant: { id: string; domains: string[]; status: string };
      temporaryPassword: string;
    };
    expect(created.restaurant.domains).toEqual(["tamra-demo.localhost"]);
    expect(created.restaurant.status).toBe("active");
    expect(created.temporaryPassword.length).toBeGreaterThanOrEqual(10);

    // Tenant host MUST NOT reach platform admin routes (404)
    const tenantHostBlocked = await adminListRestaurants(
      makeReq("GET", "tamra-demo.localhost:3000", "/api/v1/admin/restaurants", {
        cookie: adminCookie,
      }),
    );
    expect(tenantHostBlocked.status).toBe(404);

    // Owner (non-admin) session MUST NOT reach platform admin routes (403)
    const ownerLogin = await staffLogin(
      makeReq("POST", "tamra-demo.localhost:3000", "/api/v1/auth/staff/login", {
        body: { phone: "9811111111", password: created.temporaryPassword },
        ip: "203.0.113.22",
      }),
    );
    expect(ownerLogin.status).toBe(200);
    const ownerCookie = extractCookiePair(ownerLogin);

    const nonAdminBlocked = await adminListRestaurants(
      makeReq("GET", adminHost, "/api/v1/admin/restaurants", { cookie: ownerCookie }),
    );
    expect(nonAdminBlocked.status).toBe(403);

    // Create second restaurant with later expiry; verify expiring-soon sorting
    await adminCreateRestaurant(
      makeReq("POST", adminHost, "/api/v1/admin/restaurants", {
        cookie: adminCookie,
        body: {
          name: "Later Bistro",
          domains: ["later.localhost"],
          paidUntil: new Date(Date.now() + 120 * 86_400_000).toISOString(),
          ownerName: "Nisha",
          ownerPhone: "9822222222",
        },
      }),
    );

    const listRes = await adminListRestaurants(
      makeReq("GET", adminHost, "/api/v1/admin/restaurants", { cookie: adminCookie }),
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { restaurants: Array<{ name: string }> };
    expect(listJson.restaurants[0]?.name).toBe("Tamra Demo");

    // Manual UPI payment: unique UTR enforced (409 on duplicate)
    const periodEnd = new Date(Date.now() + 60 * 86_400_000).toISOString();
    const pay1 = await adminRecordPayment(
      makeReq("POST", adminHost, `/api/v1/admin/restaurants/${created.restaurant.id}/payments`, {
        cookie: adminCookie,
        body: {
          amountPaise: 99900,
          utr: "utr41234567890",
          paidOn: new Date().toISOString(),
          periodEnd,
        },
      }),
      { params: Promise.resolve({ id: created.restaurant.id }) },
    );
    expect(pay1.status).toBe(201);

    const payDup = await adminRecordPayment(
      makeReq("POST", adminHost, `/api/v1/admin/restaurants/${created.restaurant.id}/payments`, {
        cookie: adminCookie,
        body: {
          amountPaise: 99900,
          utr: "UTR41234567890",
          paidOn: new Date().toISOString(),
          periodEnd,
        },
      }),
      { params: Promise.resolve({ id: created.restaurant.id }) },
    );
    expect(payDup.status).toBe(409);

    // Suspend -> backdate suspendedAt by 5 days -> resume twice -> hook runs STRICTLY ONCE
    let hookCalls = 0;
    let totalExtendedMs = 0;
    registerSuspensionResumeHook(async ({ extendMs }) => {
      hookCalls++;
      totalExtendedMs += extendMs;
    });

    const suspendRes = await adminPatchRestaurant(
      makeReq("PATCH", adminHost, `/api/v1/admin/restaurants/${created.restaurant.id}`, {
        cookie: adminCookie,
        body: { status: "suspended" },
      }),
      { params: Promise.resolve({ id: created.restaurant.id }) },
    );
    expect(suspendRes.status).toBe(200);

    const fiveDaysAgo = new Date(Date.now() - 5 * 86_400_000);
    await getRestaurantModel().updateOne(
      { _id: new mongoose.Types.ObjectId(created.restaurant.id) },
      { $set: { suspendedAt: fiveDaysAgo } },
    );

    const resume1 = await adminPatchRestaurant(
      makeReq("PATCH", adminHost, `/api/v1/admin/restaurants/${created.restaurant.id}`, {
        cookie: adminCookie,
        body: { status: "active" },
      }),
      { params: Promise.resolve({ id: created.restaurant.id }) },
    );
    const resume2 = await adminPatchRestaurant(
      makeReq("PATCH", adminHost, `/api/v1/admin/restaurants/${created.restaurant.id}`, {
        cookie: adminCookie,
        body: { status: "active" },
      }),
      { params: Promise.resolve({ id: created.restaurant.id }) },
    );
    expect(resume1.status).toBe(200);
    expect(resume2.status).toBe(200);
    expect(hookCalls).toBe(1);
    expect(totalExtendedMs).toBeGreaterThanOrEqual(4.9 * 86_400_000);

    // Verify no plaintext owner temp password leaked in platformAuditLogs
    const auditRaw = JSON.stringify(await getPlatformAuditModel().find({}).lean());
    expect(auditRaw).not.toContain(created.temporaryPassword);
    expect(auditRaw).not.toContain(adminPassword);
  });
});
