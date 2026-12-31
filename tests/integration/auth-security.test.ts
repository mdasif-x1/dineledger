import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { POST as staffLogin } from "@/app/api/v1/auth/staff/login/route";
import { POST as staffChangePassword } from "@/app/api/v1/auth/staff/change-password/route";
import { POST as customerLookup } from "@/app/api/v1/customers/lookup/route";
import { GET as staffList, POST as staffCreate } from "@/app/api/v1/staff/route";
import { PATCH as staffUpdate } from "@/app/api/v1/staff/[id]/route";
import { POST as staffResetPassword } from "@/app/api/v1/staff/[id]/reset-password/route";
import { syncCustomerIndexes } from "@/modules/customers";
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

});
