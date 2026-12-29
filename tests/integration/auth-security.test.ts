import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { POST as customerLogin } from "@/app/api/v1/auth/customer/login/route";
import { POST as customerChangePin } from "@/app/api/v1/auth/customer/change-pin/route";
import { POST as staffLogin } from "@/app/api/v1/auth/staff/login/route";
import { POST as staffChangePassword } from "@/app/api/v1/auth/staff/change-password/route";
import { POST as logout } from "@/app/api/v1/auth/logout/route";
import { POST as customerLookup } from "@/app/api/v1/customers/lookup/route";
import { POST as customerCreateLogin } from "@/app/api/v1/customers/[id]/create-login/route";
import { POST as customerResetPin } from "@/app/api/v1/customers/[id]/reset-pin/route";
import { POST as customerUnlock } from "@/app/api/v1/customers/[id]/unlock/route";
import { GET as staffList, POST as staffCreate } from "@/app/api/v1/staff/route";
import { PATCH as staffUpdate } from "@/app/api/v1/staff/[id]/route";
import { POST as staffResetPassword } from "@/app/api/v1/staff/[id]/reset-password/route";
import { syncCustomerIndexes, upsertCustomer } from "@/modules/customers";
import { createRestaurant, syncRestaurantIndexes } from "@/modules/restaurant";
import { getAuditLogModel, syncAuditIndexes } from "@/platform/audit";
import {
  buildStaffUsername,
  ensureAuthCollections,
  resetAuthCacheForTests,
} from "@/platform/auth";
import { getAuthStateModel, syncAuthStateIndexes } from "@/platform/authState";
import { connectDb, disconnectDb } from "@/platform/db";
import { resetEnvCacheForTests } from "@/platform/env";
import { getIdempotencyModel, syncIdempotencyIndexes } from "@/platform/idempotency";
import { resetRateLimiterCacheForTests } from "@/platform/ratelimit";
import { provisionUserAccount } from "@/platform/session";
import { invalidateTenantCache } from "@/platform/tenant";
import { startTestMongo, type TestMongoHandle } from "../helpers/mongo";

let mongoHandle: TestMongoHandle;

function extractCookiePair(res: Response): string {
  const cookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [];
  const raw = cookies[0] ?? res.headers.get("set-cookie") ?? "";
  return raw.split(";")[0] ?? "";
}

function makePost(
  host: string,
  path: string,
  body: unknown,
  opts?: { cookie?: string; idempotencyKey?: string; ip?: string },
) {
  return new Request(`http://${host}${path}`, {
    method: "POST",
    headers: {
      host,
      origin: `http://${host}`,
      "content-type": "application/json",
      ...(opts?.cookie ? { cookie: opts.cookie } : {}),
      ...(opts?.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}),
      "x-forwarded-for": opts?.ip ?? "198.51.100.10",
    },
    body: JSON.stringify(body),
  });
}

function makePatch(host: string, path: string, body: unknown, cookie: string) {
  return new Request(`http://${host}${path}`, {
    method: "PATCH",
    headers: {
      host,
      origin: `http://${host}`,
      "content-type": "application/json",
      cookie,
    },
    body: JSON.stringify(body),
  });
}

function makeGet(host: string, path: string, cookie: string) {
  return new Request(`http://${host}${path}`, {
    method: "GET",
    headers: { host, cookie },
  });
}

describe("T3: accounts, authentication, lockout, expiry, idempotency, and isolation", () => {
  const hostA = "tamra.localhost:3000";
  const hostB = "other.localhost:3000";
  let tenantAId = "";
  let tenantBId = "";
  let ownerACookie = "";
  let ownerBCookie = "";
  const ownerAPhone = "9810000001";
  const ownerAPassword = "OwnerStrongPassword1";
  const ownerBPhone = "9820000001";
  const ownerBPassword = "OtherOwnerPassword1";

  beforeAll(async () => {
    mongoHandle = await startTestMongo("t3_auth_security");
    process.env.APP_ENV = "local";
    process.env.LOG_LEVEL = "silent";
    process.env.MONGODB_URI = mongoHandle.uri;
    process.env.AUTH_SECRET = "t3_secret_0123456789abcdef0123456789abcdef";
    process.env.PLATFORM_DOMAIN = "admin.localhost:3000";
    resetEnvCacheForTests();
    resetAuthCacheForTests();
    resetRateLimiterCacheForTests();
    invalidateTenantCache();

    const instance = await connectDb();
    await instance.connection.dropDatabase();
    await ensureAuthCollections();
    await Promise.all([
      syncRestaurantIndexes(),
      syncAuditIndexes(),
      syncIdempotencyIndexes(),
      syncAuthStateIndexes(),
      syncCustomerIndexes(),
    ]);

    const paidUntil = new Date(Date.now() + 90 * 86_400_000);
    const tenantA = await createRestaurant({
      name: "Tamra",
      tagline: "Modern Indian Kitchen",
      isSampleDemo: true,
      domains: ["tamra.localhost"],
      plan: "pilot",
      paidUntil,
      graceDays: 7,
    });
    const tenantB = await createRestaurant({
      name: "Other Bistro",
      tagline: "",
      isSampleDemo: false,
      domains: ["other.localhost"],
      plan: "pilot",
      paidUntil,
      graceDays: 7,
    });
    tenantAId = tenantA.id;
    tenantBId = tenantB.id;

    await provisionUserAccount({
      username: buildStaffUsername(tenantAId, ownerAPhone),
      name: "Owner A",
      phoneE164: `+91${ownerAPhone}`,
      restaurantId: tenantAId,
      role: "owner",
      secret: ownerAPassword,
      mustChangeSecret: false,
    });
    await provisionUserAccount({
      username: buildStaffUsername(tenantBId, ownerBPhone),
      name: "Owner B",
      phoneE164: `+91${ownerBPhone}`,
      restaurantId: tenantBId,
      role: "owner",
      secret: ownerBPassword,
      mustChangeSecret: false,
    });

    const loginARes = await staffLogin(
      makePost(hostA, "/api/v1/auth/staff/login", { phone: ownerAPhone, password: ownerAPassword }),
    );
    expect(loginARes.status).toBe(200);
    ownerACookie = extractCookiePair(loginARes);
    expect(ownerACookie.length).toBeGreaterThan(10);

    const loginBRes = await staffLogin(
      makePost(hostB, "/api/v1/auth/staff/login", { phone: ownerBPhone, password: ownerBPassword }, { ip: "198.51.100.11" }),
    );
    expect(loginBRes.status).toBe(200);
    ownerBCookie = extractCookiePair(loginBRes);
  });

  afterAll(async () => {
    const instance = await connectDb();
    await instance.connection.dropDatabase();
    await disconnectDb();
    if (mongoHandle) await mongoHandle.stop();
  });

  it("returns identical failure messages for unknown phone and wrong password (no enumeration)", async () => {
    const unknownRes = await staffLogin(
      makePost(hostA, "/api/v1/auth/staff/login", { phone: "9999999999", password: "WrongPassword1" }, { ip: "198.51.100.20" }),
    );
    const wrongRes = await staffLogin(
      makePost(hostA, "/api/v1/auth/staff/login", { phone: ownerAPhone, password: "WrongPassword1" }, { ip: "198.51.100.21" }),
    );
    expect(unknownRes.status).toBe(401);
    expect(wrongRes.status).toBe(401);
    const unknownJson = (await unknownRes.json()) as { error: { message: string } };
    const wrongJson = (await wrongRes.json()) as { error: { message: string } };
    expect(unknownJson.error.message).toBe(wrongJson.error.message);

    // Reset owner A failed attempts so later tests start clean.
    await getAuthStateModel().updateOne({ phone: `+91${ownerAPhone}` }, { $set: { failedAttempts: 0 } });
  });

  it("enforces staff temp-password gate, password change session revocation, deactivation, and owner-only reset", async () => {
    const staffPhone = "9810000002";
    const createRes = await staffCreate(
      makePost(hostA, "/api/v1/staff", { name: "Rohan Counter", phone: staffPhone }, { cookie: ownerACookie }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      staff: { id: string };
      temporaryPassword: string;
    };
    expect(created.temporaryPassword.length).toBeGreaterThanOrEqual(10);

    // Login with temp password -> mustChangeSecret = true
    const sLogin = await staffLogin(
      makePost(hostA, "/api/v1/auth/staff/login", { phone: staffPhone, password: created.temporaryPassword }, { ip: "198.51.100.30" }),
    );
    expect(sLogin.status).toBe(200);
    const sJson = (await sLogin.json()) as { mustChangeSecret: boolean };
    expect(sJson.mustChangeSecret).toBe(true);
    const tempCookie = extractCookiePair(sLogin);

    // Blocked from lookup until secret changed
    const blockedLookup = await customerLookup(
      makePost(hostA, "/api/v1/customers/lookup", { phone: "9810000099" }, { cookie: tempCookie }),
    );
    expect(blockedLookup.status).toBe(403);

    // Change password -> revokes existing session immediately
    const newPassword = "RohanStrongPassword9";
    const changeRes = await staffChangePassword(
      makePost(
        hostA,
        "/api/v1/auth/staff/change-password",
        { currentPassword: created.temporaryPassword, newPassword },
        { cookie: tempCookie },
      ),
    );
    expect(changeRes.status).toBe(200);

    // Old cookie must now be rejected
    const revokedCheck = await customerLookup(
      makePost(hostA, "/api/v1/customers/lookup", { phone: "9810000099" }, { cookie: tempCookie }),
    );
    expect(revokedCheck.status).toBe(401);

    // Re-login with new password succeeds and unlocks staff endpoints (but NOT owner-only routes)
    const freshLogin = await staffLogin(
      makePost(hostA, "/api/v1/auth/staff/login", { phone: staffPhone, password: newPassword }, { ip: "198.51.100.31" }),
    );
    expect(freshLogin.status).toBe(200);
    const staffCookie = extractCookiePair(freshLogin);

    const allowedLookup = await customerLookup(
      makePost(hostA, "/api/v1/customers/lookup", { phone: "9810000099" }, { cookie: staffCookie }),
    );
    expect(allowedLookup.status).toBe(200);

    const staffListForbidden = await staffList(makeGet(hostA, "/api/v1/staff", staffCookie));
    expect(staffListForbidden.status).toBe(403);

    // Owner reset password is idempotent and NEVER stores plaintext password
    const resetKey = "reset-staff-key-0001";
    const reset1 = await staffResetPassword(
      makePost(
        hostA,
        `/api/v1/staff/${created.staff.id}/reset-password`,
        {},
        { cookie: ownerACookie, idempotencyKey: resetKey },
      ),
      { params: Promise.resolve({ id: created.staff.id }) },
    );
    expect(reset1.status).toBe(200);
    const reset1Json = (await reset1.json()) as { temporaryPassword: string; secretAlreadyIssued: boolean };
    expect(reset1Json.secretAlreadyIssued).toBe(false);
    expect(reset1Json.temporaryPassword).toBeTruthy();

    const resetReplay = await staffResetPassword(
      makePost(
        hostA,
        `/api/v1/staff/${created.staff.id}/reset-password`,
        {},
        { cookie: ownerACookie, idempotencyKey: resetKey },
      ),
      { params: Promise.resolve({ id: created.staff.id }) },
    );
    const replayJson = (await resetReplay.json()) as { temporaryPassword?: string; secretAlreadyIssued: boolean };
    expect(replayJson.secretAlreadyIssued).toBe(true);
    expect(replayJson.temporaryPassword).toBeUndefined();

    // Ensure no plaintext temporary password exists in idempotencyKeys or auditLogs
    const idemRaw = JSON.stringify(
      await getIdempotencyModel().find({ restaurantId: new mongoose.Types.ObjectId(tenantAId) }).lean(),
    );
    const auditRaw = JSON.stringify(
      await getAuditLogModel().find({ restaurantId: new mongoose.Types.ObjectId(tenantAId) }).lean(),
    );
    expect(idemRaw).not.toContain(reset1Json.temporaryPassword);
    expect(auditRaw).not.toContain(reset1Json.temporaryPassword);
    expect(auditRaw).not.toContain(created.temporaryPassword);

    // Deactivation revokes sessions immediately
    const relogin = await staffLogin(
      makePost(hostA, "/api/v1/auth/staff/login", { phone: staffPhone, password: reset1Json.temporaryPassword }, { ip: "198.51.100.32" }),
    );
    const reloginCookie = extractCookiePair(relogin);
    const deact = await staffUpdate(
      makePatch(hostA, `/api/v1/staff/${created.staff.id}`, { active: false }, ownerACookie),
      { params: Promise.resolve({ id: created.staff.id }) },
    );
    expect(deact.status).toBe(200);
    const afterDeact = await customerLookup(
      makePost(hostA, "/api/v1/customers/lookup", { phone: "9810000099" }, { cookie: reloginCookie }),
    );
    expect(afterDeact.status).toBe(401);
  });

  it("enforces customer PIN creation, idempotency, lockout escalation (15m -> 1h), unlock, 72h expiry, reset, logout, and tenant isolation", async () => {
    const custPhone = "9810000055";
    const custA = await upsertCustomer(tenantAId, `+91${custPhone}`, "Meera");
    const custB = await upsertCustomer(tenantBId, "+919820000055", "Tenant B Diner");

    // Cross-tenant owner cookie hitting Tenant A host -> 403
    const crossHost = await customerLookup(
      makePost(hostA, "/api/v1/customers/lookup", { phone: custPhone }, { cookie: ownerBCookie }),
    );
    expect(crossHost.status).toBe(403);

    // Owner A trying to reset Tenant B customer -> 404
    const crossCustomer = await customerResetPin(
      makePost(
        hostA,
        `/api/v1/customers/${custB.id}/reset-pin`,
        {},
        { cookie: ownerACookie, idempotencyKey: "cross-tenant-key-1" },
      ),
      { params: Promise.resolve({ id: custB.id }) },
    );
    expect(crossCustomer.status).toBe(404);

    // Create login (idempotent, never stores PIN)
    const createKey = "cust-create-login-01";
    const create1 = await customerCreateLogin(
      makePost(
        hostA,
        `/api/v1/customers/${custA.id}/create-login`,
        {},
        { cookie: ownerACookie, idempotencyKey: createKey },
      ),
      { params: Promise.resolve({ id: custA.id }) },
    );
    expect(create1.status).toBe(200);
    const c1Json = (await create1.json()) as { temporaryPin: string; waLink: string; secretAlreadyIssued: boolean };
    expect(c1Json.temporaryPin).toMatch(/^\d{6}$/);
    expect(c1Json.waLink).toContain("https://wa.me/919810000055");
    expect(c1Json.secretAlreadyIssued).toBe(false);

    const createReplay = await customerCreateLogin(
      makePost(
        hostA,
        `/api/v1/customers/${custA.id}/create-login`,
        {},
        { cookie: ownerACookie, idempotencyKey: createKey },
      ),
      { params: Promise.resolve({ id: custA.id }) },
    );
    const replayJson = (await createReplay.json()) as { temporaryPin?: string; secretAlreadyIssued: boolean };
    expect(replayJson.secretAlreadyIssued).toBe(true);
    expect(replayJson.temporaryPin).toBeUndefined();

    // 5 failed attempts -> 15 min lockout (423 + Retry-After)
    for (let i = 0; i < 4; i++) {
      const fail = await customerLogin(
        makePost(hostA, "/api/v1/auth/customer/login", { phone: custPhone, pin: "000001" }, { ip: `198.51.100.${40 + i}` }),
      );
      expect(fail.status).toBe(401);
    }
    const lock1 = await customerLogin(
      makePost(hostA, "/api/v1/auth/customer/login", { phone: custPhone, pin: "000001" }, { ip: "198.51.100.45" }),
    );
    expect(lock1.status).toBe(423);
    expect(Number(lock1.headers.get("retry-after"))).toBe(900);

    // Unlock customer -> login allowed again
    const unlockRes = await customerUnlock(
      makePost(hostA, `/api/v1/customers/${custA.id}/unlock`, {}, { cookie: ownerACookie }),
      { params: Promise.resolve({ id: custA.id }) },
    );
    expect(unlockRes.status).toBe(200);

    // Second lockout within 24 hours escalates to 1 hour (3600s)
    for (let i = 0; i < 4; i++) {
      await customerLogin(
        makePost(hostA, "/api/v1/auth/customer/login", { phone: custPhone, pin: "000002" }, { ip: `198.51.100.${50 + i}` }),
      );
    }
    const lock2 = await customerLogin(
      makePost(hostA, "/api/v1/auth/customer/login", { phone: custPhone, pin: "000002" }, { ip: "198.51.100.55" }),
    );
    expect(lock2.status).toBe(423);
    expect(Number(lock2.headers.get("retry-after"))).toBe(3600);

    // Unlock, then backdate tempSecretExpiresAt past 72h -> login rejected (403)
    await customerUnlock(
      makePost(hostA, `/api/v1/customers/${custA.id}/unlock`, {}, { cookie: ownerACookie }),
      { params: Promise.resolve({ id: custA.id }) },
    );
    await getAuthStateModel().updateOne(
      { restaurantId: new mongoose.Types.ObjectId(tenantAId), phone: `+91${custPhone}` },
      { $set: { tempSecretExpiresAt: new Date(Date.now() - 60_000) } },
    );
    const expiredRes = await customerLogin(
      makePost(hostA, "/api/v1/auth/customer/login", { phone: custPhone, pin: c1Json.temporaryPin }, { ip: "198.51.100.60" }),
    );
    expect(expiredRes.status).toBe(403);

    // Owner reset issues a fresh valid 72h PIN
    const pinReset = await customerResetPin(
      makePost(
        hostA,
        `/api/v1/customers/${custA.id}/reset-pin`,
        {},
        { cookie: ownerACookie, idempotencyKey: "cust-pin-reset-key-1" },
      ),
      { params: Promise.resolve({ id: custA.id }) },
    );
    expect(pinReset.status).toBe(200);
    const pinResetJson = (await pinReset.json()) as { temporaryPin: string };

    // Login with fresh PIN, change PIN, re-login, then logout
    const cLogin = await customerLogin(
      makePost(hostA, "/api/v1/auth/customer/login", { phone: custPhone, pin: pinResetJson.temporaryPin }, { ip: "198.51.100.61" }),
    );
    expect(cLogin.status).toBe(200);
    const cTempCookie = extractCookiePair(cLogin);

    const newPin = pinResetJson.temporaryPin === "654321" ? "123456" : "654321";
    const cChange = await customerChangePin(
      makePost(hostA, "/api/v1/auth/customer/change-pin", { currentPin: pinResetJson.temporaryPin, newPin }, { cookie: cTempCookie }),
    );
    expect(cChange.status).toBe(200);

    const cFresh = await customerLogin(
      makePost(hostA, "/api/v1/auth/customer/login", { phone: custPhone, pin: newPin }, { ip: "198.51.100.62" }),
    );
    expect(cFresh.status).toBe(200);
    const cFreshCookie = extractCookiePair(cFresh);

    const logoutRes = await logout(makePost(hostA, "/api/v1/auth/logout", {}, { cookie: cFreshCookie }));
    expect(logoutRes.status).toBe(200);

    const afterLogout = await logout(makePost(hostA, "/api/v1/auth/logout", {}, { cookie: cFreshCookie }));
    expect(afterLogout.status).toBe(401);

    // Double-check no plaintext PINs leaked to auditLogs or idempotencyKeys
    const auditRaw = JSON.stringify(
      await getAuditLogModel().find({ restaurantId: new mongoose.Types.ObjectId(tenantAId) }).lean(),
    );
    const idemRaw = JSON.stringify(
      await getIdempotencyModel().find({ restaurantId: new mongoose.Types.ObjectId(tenantAId) }).lean(),
    );
    expect(auditRaw).not.toContain(c1Json.temporaryPin);
    expect(auditRaw).not.toContain(pinResetJson.temporaryPin);
    expect(auditRaw).not.toContain(newPin);
    expect(idemRaw).not.toContain(c1Json.temporaryPin);
    expect(idemRaw).not.toContain(pinResetJson.temporaryPin);
  });

  it("locks accounts atomically under 10 parallel failed login attempts (Mezora handoff regression)", async () => {
    const racePhone = "9810000077";
    const raceCust = await upsertCustomer(tenantAId, `+91${racePhone}`, "Race Diner");
    await customerCreateLogin(
      makePost(
        hostA,
        `/api/v1/customers/${raceCust.id}/create-login`,
        {},
        { cookie: ownerACookie, idempotencyKey: "race-lockout-create-1" },
      ),
      { params: Promise.resolve({ id: raceCust.id }) },
    );

    const attempts = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        customerLogin(
          makePost(
            hostA,
            "/api/v1/auth/customer/login",
            { phone: racePhone, pin: "000099" },
            { ip: `198.51.100.${100 + idx}` },
          ),
        ),
      ),
    );
    const lockedResponses = attempts.filter((r) => r.status === 423);
    expect(lockedResponses.length).toBeGreaterThanOrEqual(1);

    const state = await getAuthStateModel()
      .findOne({ restaurantId: new mongoose.Types.ObjectId(tenantAId), phone: `+91${racePhone}` })
      .lean();
    expect(state?.lockedUntil).toBeTruthy();
    expect(new Date(state!.lockedUntil!).getTime()).toBeGreaterThan(Date.now());
  });
});
