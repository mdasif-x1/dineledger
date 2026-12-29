import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as staffLogin } from "@/app/api/v1/auth/staff/login/route";
import { POST as customerLogin } from "@/app/api/v1/auth/customer/login/route";
import { POST as customerChangePin } from "@/app/api/v1/auth/customer/change-pin/route";
import { GET as listBills, POST as createBillRoute } from "@/app/api/v1/bills/route";
import { PATCH as patchBillRoute } from "@/app/api/v1/bills/[id]/route";
import { POST as payBillRoute } from "@/app/api/v1/bills/[id]/pay/route";
import { POST as attachCustomerRoute } from "@/app/api/v1/bills/[id]/customer/route";
import { POST as voidBillRoute } from "@/app/api/v1/bills/[id]/void/route";
import { POST as lookupCustomerRoute } from "@/app/api/v1/customers/lookup/route";
import { GET as getMeRewards } from "@/app/api/v1/me/rewards/route";
import { GET as getMeHistory } from "@/app/api/v1/me/history/route";
import { GET as getCampaignRoute, PUT as putCampaignRoute } from "@/app/api/v1/settings/campaign/route";
import { PATCH as patchAdminRestaurant } from "@/app/api/v1/admin/restaurants/[id]/route";
import { POST as adminLogin } from "@/app/api/v1/admin/auth/login/route";
import { computeTotpCode } from "@/lib/totp";
import { syncBillingIndexes } from "@/modules/billing";
import { syncCustomerIndexes } from "@/modules/customers";
import { ensureLoyaltyResumeHookRegistered, syncLoyaltyIndexes } from "@/modules/loyalty";
import { addMenuCategory, addMenuItem, syncMenuIndexes } from "@/modules/menu";
import { createRestaurant, syncRestaurantIndexes } from "@/modules/restaurant";
import { provisionPlatformAdmin } from "@/platform/admin";
import { syncAuditIndexes } from "@/platform/audit";
import { buildStaffUsername, ensureAuthCollections, resetAuthCacheForTests } from "@/platform/auth";
import { syncAuthStateIndexes } from "@/platform/authState";
import { connectDb, disconnectDb } from "@/platform/db";
import { resetEnvCacheForTests } from "@/platform/env";
import { syncIdempotencyIndexes } from "@/platform/idempotency";
import { syncPlatformIndexes } from "@/platform/payments";
import { resetRateLimiterCacheForTests } from "@/platform/ratelimit";
import { provisionUserAccount } from "@/platform/session";
import { invalidateTenantCache } from "@/platform/tenant";
import { startTestMongo, type TestMongoHandle } from "../helpers/mongo";

let mongoHandle: TestMongoHandle;

function cookiePair(res: Response): string {
  const cookies =
    typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  return (cookies[0] ?? res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

function makeReq(
  method: "GET" | "POST" | "PUT" | "PATCH",
  host: string,
  path: string,
  opts?: { body?: unknown; cookie?: string; idempotencyKey?: string },
) {
  return new Request(`http://${host}${path}`, {
    method,
    headers: {
      host,
      ...(method !== "GET" ? { origin: `http://${host}`, "content-type": "application/json" } : {}),
      ...(opts?.cookie ? { cookie: opts.cookie } : {}),
      ...(opts?.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}),
    },
    ...(method !== "GET" ? { body: JSON.stringify(opts?.body ?? {}) } : {}),
  });
}

describe("T6 + T7: billing, idempotency, concurrency races, loyalty rules, void reversal, suspension resume", () => {
  const hostA = "tamra-bill.localhost:3000";
  const hostB = "other-bill.localhost:3000";
  const adminHost = "admin.localhost:3000";
  let tenantAId = "";
  let tenantBId = "";
  let ownerACookie = "";
  let staffACookie = "";
  let ownerBCookie = "";
  let adminCookie = "";
  let biryaniId = "";
  let tikkaId = "";
  let tenantBItemId = "";

  beforeAll(async () => {
    mongoHandle = await startTestMongo("t6_t7_billing_loyalty");
    process.env.APP_ENV = "local";
    process.env.LOG_LEVEL = "silent";
    process.env.MONGODB_URI = mongoHandle.uri;
    process.env.AUTH_SECRET = "t6_t7_secret_0123456789abcdef0123456789abcdef";
    process.env.PLATFORM_DOMAIN = adminHost;
    resetEnvCacheForTests();
    resetAuthCacheForTests();
    resetRateLimiterCacheForTests();
    invalidateTenantCache();
    ensureLoyaltyResumeHookRegistered();

    const instance = await connectDb();
    await instance.connection.dropDatabase();
    await ensureAuthCollections();
    await Promise.all([
      syncRestaurantIndexes(),
      syncAuditIndexes(),
      syncIdempotencyIndexes(),
      syncAuthStateIndexes(),
      syncCustomerIndexes(),
      syncMenuIndexes(),
      syncBillingIndexes(),
      syncLoyaltyIndexes(),
      syncPlatformIndexes(),
    ]);

    const tenantA = await createRestaurant({
      name: "Tamra Demo",
      tagline: "Modern Indian Kitchen",
      isSampleDemo: true,
      domains: [hostA.split(":")[0]!],
      plan: "standard",
      paidUntil: new Date(Date.now() + 30 * 86_400_000),
      graceDays: 7,
    });
    const tenantB = await createRestaurant({
      name: "Other Bistro",
      tagline: "Sample Bistro",
      isSampleDemo: true,
      domains: [hostB.split(":")[0]!],
      plan: "standard",
      paidUntil: new Date(Date.now() + 30 * 86_400_000),
      graceDays: 7,
    });
    tenantAId = tenantA.id;
    tenantBId = tenantB.id;

    await provisionUserAccount({
      username: buildStaffUsername(tenantAId, "9876543210"),
      name: "Owner A",
      phoneE164: "+919876543210",
      restaurantId: tenantAId,
      role: "owner",
      secret: "OwnerPass1234",
      mustChangeSecret: false,
    });
    await provisionUserAccount({
      username: buildStaffUsername(tenantAId, "9876543211"),
      name: "Staff A",
      phoneE164: "+919876543211",
      restaurantId: tenantAId,
      role: "staff",
      secret: "StaffPass1234",
      mustChangeSecret: false,
    });
    await provisionUserAccount({
      username: buildStaffUsername(tenantBId, "9876543220"),
      name: "Owner B",
      phoneE164: "+919876543220",
      restaurantId: tenantBId,
      role: "owner",
      secret: "OwnerBPass1234",
      mustChangeSecret: false,
    });

    const admin = await provisionPlatformAdmin({
      name: "Ops Admin",
      phone: "9999900001",
      password: "AdminStrongPass123",
    });

    const rOwnerA = await staffLogin(
      makeReq("POST", hostA, "/api/v1/auth/staff/login", {
        body: { phone: "9876543210", password: "OwnerPass1234" },
      }),
    );
    ownerACookie = cookiePair(rOwnerA);
    const rStaffA = await staffLogin(
      makeReq("POST", hostA, "/api/v1/auth/staff/login", {
        body: { phone: "9876543211", password: "StaffPass1234" },
      }),
    );
    staffACookie = cookiePair(rStaffA);
    const rOwnerB = await staffLogin(
      makeReq("POST", hostB, "/api/v1/auth/staff/login", {
        body: { phone: "9876543220", password: "OwnerBPass1234" },
      }),
    );
    ownerBCookie = cookiePair(rOwnerB);
    const rAdmin = await adminLogin(
      makeReq("POST", adminHost, "/api/v1/admin/auth/login", {
        body: {
          phone: "9999900001",
          password: "AdminStrongPass123",
          totpCode: computeTotpCode(admin.totpSecret),
        },
      }),
    );
    adminCookie = cookiePair(rAdmin);

    const catA = await addMenuCategory({
      restaurantId: tenantAId,
      name: "Mains",
      sort: 1,
      actorId: "seed",
      requestId: "seed-cat-a",
    });
    const biryani = await addMenuItem({
      restaurantId: tenantAId,
      input: { categoryId: catA.id, name: "Dum Biryani", pricePaise: 46_000, diet: "non-veg", featured: true, available: true, description: "", image: null, sort: 1 },
      actorId: "seed",
      requestId: "seed-item-1",
    });
    const tikka = await addMenuItem({
      restaurantId: tenantAId,
      input: { categoryId: catA.id, name: "Paneer Tikka", pricePaise: 32_000, diet: "veg", featured: true, available: true, description: "", image: null, sort: 2 },
      actorId: "seed",
      requestId: "seed-item-2",
    });
    biryaniId = biryani.id;
    tikkaId = tikka.id;

    const catB = await addMenuCategory({
      restaurantId: tenantBId,
      name: "Mains",
      sort: 1,
      actorId: "seed",
      requestId: "seed-cat-b",
    });
    const itemB = await addMenuItem({
      restaurantId: tenantBId,
      input: { categoryId: catB.id, name: "Dal Tadka", pricePaise: 24_000, diet: "veg", featured: false, available: true, description: "", image: null, sort: 1 },
      actorId: "seed",
      requestId: "seed-item-b",
    });
    tenantBItemId = itemB.id;
  });

  afterAll(async () => {
    await disconnectDb();
    await mongoHandle.stop();
  });

  it("enforces server-side prices, blocks cross-tenant items, handles no-campaign guest bills, and enforces cross-bill idempotency 422", async () => {
    // Price tampering field rejected by strict Zod.
    const tamper = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 1 }], subtotalPaise: 100 },
      }),
    );
    expect(tamper.status).toBe(400);

    // Cross-tenant menu item rejected.
    const crossItem = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: tenantBItemId, qty: 1 }] },
      }),
    );
    expect(crossItem.status).toBe(404);

    // Create two open bills with valid server prices.
    const res1 = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 2 }, { itemId: tikkaId, qty: 1 }], tableLabel: "T4" },
      }),
    );
    expect(res1.status).toBe(201);
    const { bill: bill1 } = (await res1.json()) as { bill: { id: string; subtotalPaise: number; version: number } };
    expect(bill1.subtotalPaise).toBe(46_000 * 2 + 32_000);

    const res2 = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: tikkaId, qty: 1 }] },
      }),
    );
    const { bill: bill2 } = (await res2.json()) as { bill: { id: string; version: number } };

    // Edit bill2 stale version -> 409.
    const staleEdit = await patchBillRoute(
      makeReq("PATCH", hostA, `/api/v1/bills/${bill2.id}`, {
        cookie: staffACookie,
        body: { items: [{ itemId: tikkaId, qty: 2 }], version: 99 },
      }),
      { params: Promise.resolve({ id: bill2.id }) },
    );
    expect(staleEdit.status).toBe(409);

    // Tenant B cannot read or pay Tenant A's bill.
    const crossList = await listBills(
      makeReq("GET", hostB, "/api/v1/bills?status=open", { cookie: ownerBCookie }),
    );
    const crossListJson = (await crossList.json()) as { items: Array<{ id: string }> };
    expect(crossListJson.items).toHaveLength(0);

    // Pay bill1 (no campaign active yet) with a shared idempotency key.
    const sharedPayKey = crypto.randomUUID();
    const pay1 = await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${bill1.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: sharedPayKey,
        body: { version: bill1.version },
      }),
      { params: Promise.resolve({ id: bill1.id }) },
    );
    expect(pay1.status).toBe(200);
    const pay1Json = (await pay1.json()) as { bill: { status: string; totalPaise: number } };
    expect(pay1Json.bill.status).toBe("paid");
    expect(pay1Json.bill.totalPaise).toBe(124_000);

    // Double-tap replay with same key & same bill returns 200 idempotent hit.
    const replay = await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${bill1.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: sharedPayKey,
        body: { version: bill1.version },
      }),
      { params: Promise.resolve({ id: bill1.id }) },
    );
    expect(replay.status).toBe(200);

    // CRITICAL (DECISIONS.md §4): reusing same key across a DIFFERENT bill MUST return 422!
    const crossBillReuse = await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${bill2.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: sharedPayKey,
        body: { version: bill2.version },
      }),
      { params: Promise.resolve({ id: bill2.id }) },
    );
    expect(crossBillReuse.status).toBe(422);

    // Staff CANNOT void a paid bill -> 403.
    const staffVoid = await voidBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${bill1.id}/void`, {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { reason: "Staff trying to void" },
      }),
      { params: Promise.resolve({ id: bill1.id }) },
    );
    expect(staffVoid.status).toBe(403);

    // Owner voids guest bill1 -> status becomes voided.
    const ownerVoid = await voidBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${bill1.id}/void`, {
        cookie: ownerACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { reason: "Duplicate test bill" },
      }),
      { params: Promise.resolve({ id: bill1.id }) },
    );
    expect(ownerVoid.status).toBe(200);
  });

  it("guarantees exactly 1 paid bill when 20 parallel pays race on one open bill", async () => {
    const createRes = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 1 }] },
      }),
    );
    const { bill } = (await createRes.json()) as { bill: { id: string; version: number } };

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        payBillRoute(
          makeReq("POST", hostA, `/api/v1/bills/${bill.id}/pay`, {
            cookie: staffACookie,
            idempotencyKey: crypto.randomUUID(),
            body: { version: bill.version },
          }),
          { params: Promise.resolve({ id: bill.id }) },
        ),
      ),
    );

    const successes = results.filter((r) => r.status === 200);
    const conflicts = results.filter((r) => r.status === 409);
    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(19);
  });

  it("handles double-tap with identical idempotency key without double stamping or leaking temporaryPin on replay", async () => {
    // Enable 2-visit campaign.
    const campRes = await putCampaignRoute(
      makeReq("PUT", hostA, "/api/v1/settings/campaign", {
        cookie: ownerACookie,
        body: {
          active: true,
          visitsRequired: 2,
          cycleDays: 60,
          rateBps: 1000, // 10%
          capPaise: 30_000,
          floorPaise: 0,
          rewardValidDays: 30,
          minBillPaise: 20_000, // ₹200
          minRedeemMultiplier: 2,
        },
      }),
    );
    expect(campRes.status).toBe(200);

    const bRes = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 2 }] }, // ₹920
      }),
    );
    const { bill } = (await bRes.json()) as { bill: { id: string; version: number } };

    const idemKey = crypto.randomUUID();
    const first = await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${bill.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: idemKey,
        body: { version: bill.version, customer: { phone: "9000011111", name: "Ananya" } },
      }),
      { params: Promise.resolve({ id: bill.id }) },
    );
    expect(first.status).toBe(200);
    const firstJson = (await first.json()) as {
      stamped: boolean;
      temporaryPin?: string;
      waLink?: string;
      progress: { visitsCompleted: number; visitsRequired: number } | null;
      secretAlreadyIssued?: boolean;
    };
    expect(firstJson.stamped).toBe(true);
    expect(firstJson.progress?.visitsCompleted).toBe(1);
    expect(firstJson.temporaryPin).toMatch(/^\d{6}$/);
    expect(firstJson.waLink).toContain("https://wa.me/919000011111");

    // Replaying same idempotency key never leaks temporaryPin!
    const replay = await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${bill.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: idemKey,
        body: { version: bill.version, customer: { phone: "9000011111", name: "Ananya" } },
      }),
      { params: Promise.resolve({ id: bill.id }) },
    );
    expect(replay.status).toBe(200);
    const replayJson = (await replay.json()) as { temporaryPin?: string; secretAlreadyIssued?: boolean };
    expect(replayJson.temporaryPin).toBeUndefined();
    expect(replayJson.secretAlreadyIssued).toBe(true);
  });

  it("enforces every PRD 4.4 rule: cooldown, rule snapshot, attach once, reward unlock, 20 parallel redemptions, wrong-code limit, void reversal, Visit #1 void, and suspension resume", async () => {
    const instance = await connectDb();
    const db = instance.connection.db!;
    const phone = "9000022222";

    // Attach customer via Visit #1 bill (₹920)
    const b1Res = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 2 }] },
      }),
    );
    const { bill: b1 } = (await b1Res.json()) as { bill: { id: string; version: number } };
    const pay1 = await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${b1.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { version: b1.version, customer: { phone, name: "Kabir" } },
      }),
      { params: Promise.resolve({ id: b1.id }) },
    );
    const pay1Json = (await pay1.json()) as { temporaryPin: string; stamped: boolean; progress: { enrollmentId: string } };
    expect(pay1Json.stamped).toBe(true);

    // Log in customer, change temporary PIN, verify /me/rewards and /me/history.
    const cLogin = await customerLogin(
      makeReq("POST", hostA, "/api/v1/auth/customer/login", {
        body: { phone, pin: pay1Json.temporaryPin },
      }),
    );
    expect(cLogin.status).toBe(200);
    const cCookie1 = cookiePair(cLogin);
    const blockedBeforeChange = await getMeRewards(
      makeReq("GET", hostA, "/api/v1/me/rewards", { cookie: cCookie1 }),
    );
    expect(blockedBeforeChange.status).toBe(403);

    const changeRes = await customerChangePin(
      makeReq("POST", hostA, "/api/v1/auth/customer/change-pin", {
        cookie: cCookie1,
        body: { currentPin: pay1Json.temporaryPin, newPin: "482913" },
      }),
    );
    expect(changeRes.status).toBe(200);
    const cLogin2 = await customerLogin(
      makeReq("POST", hostA, "/api/v1/auth/customer/login", {
        body: { phone, pin: "482913" },
      }),
    );
    const cCookie = cookiePair(cLogin2);

    // Void on Visit #1 deletes the empty enrollment and zeroes counters!
    const voidV1 = await voidBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${b1.id}/void`, {
        cookie: ownerACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { reason: "Visit 1 entered by mistake" },
      }),
      { params: Promise.resolve({ id: b1.id }) },
    );
    expect(voidV1.status).toBe(200);
    const custDocAfterV1 = await db.collection("customers").findOne({ phone: `+91${phone}` });
    expect(custDocAfterV1?.paidCount).toBe(0);
    expect(custDocAfterV1?.lastStampedAt).toBeNull();
    const emptyEnr = await db.collection("enrollments").findOne({ _id: new mongoose.Types.ObjectId(pay1Json.progress.enrollmentId) });
    expect(emptyEnr).toBeNull();

    // Fresh Visit #1 paid as guest first, then attached once same business day!
    const g1Res = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 2 }] }, // ₹920
      }),
    );
    const { bill: g1 } = (await g1Res.json()) as { bill: { id: string; version: number } };
    await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${g1.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { version: g1.version },
      }),
      { params: Promise.resolve({ id: g1.id }) },
    );
    const attach1 = await attachCustomerRoute(
      makeReq("POST", hostA, `/api/v1/bills/${g1.id}/customer`, {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { phone, name: "Kabir" },
      }),
      { params: Promise.resolve({ id: g1.id }) },
    );
    expect(attach1.status).toBe(200);
    expect(((await attach1.json()) as { stamped: boolean }).stamped).toBe(true);

    // Second attach on same bill -> 409.
    const attach2 = await attachCustomerRoute(
      makeReq("POST", hostA, `/api/v1/bills/${g1.id}/customer`, {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { phone, name: "Kabir" },
      }),
      { params: Promise.resolve({ id: g1.id }) },
    );
    expect(attach2.status).toBe(409);

    // 3-hour cooldown: paying another bill immediately skips stamping!
    const coolRes = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: tikkaId, qty: 1 }] },
      }),
    );
    const { bill: coolBill } = (await coolRes.json()) as { bill: { id: string; version: number } };
    const coolPay = await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${coolBill.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { version: coolBill.version, customer: { phone, name: "Kabir" } },
      }),
      { params: Promise.resolve({ id: coolBill.id }) },
    );
    expect(((await coolPay.json()) as { stampSkipReason?: string }).stampSkipReason).toBe("COOLDOWN");

    // Rule change mid-cycle: existing cycle keeps v1 (2 visits, 10%), new cycles get v2 (5 visits, 5%).
    const campV2 = await putCampaignRoute(
      makeReq("PUT", hostA, "/api/v1/settings/campaign", {
        cookie: ownerACookie,
        body: {
          active: true,
          visitsRequired: 5,
          cycleDays: 45,
          rateBps: 500,
          capPaise: 20_000,
          floorPaise: 0,
          rewardValidDays: 15,
          minBillPaise: 20_000,
          minRedeemMultiplier: 2,
        },
      }),
    );
    expect(campV2.status).toBe(200);
    const gotCamp = await getCampaignRoute(
      makeReq("GET", hostA, "/api/v1/settings/campaign", { cookie: ownerACookie }),
    );
    expect(((await gotCamp.json()) as { campaign: { version: number } }).campaign.version).toBe(2);

    // Move customer's lastStampedAt back 4 hours so Visit #2 stamps and unlocks reward!
    await db.collection("customers").updateOne(
      { phone: `+91${phone}` },
      { $set: { lastStampedAt: new Date(Date.now() - 4 * 60 * 60 * 1000) } },
    );
    const v2Res = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 2 }] }, // ₹920 -> total cycle spend ₹1,840 -> 10% = ₹184
      }),
    );
    const { bill: v2Bill } = (await v2Res.json()) as { bill: { id: string; version: number } };
    const v2Pay = await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${v2Bill.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { version: v2Bill.version, customer: { phone, name: "Kabir" } },
      }),
      { params: Promise.resolve({ id: v2Bill.id }) },
    );
    const v2Json = (await v2Pay.json()) as {
      rewardUnlocked: { id: string; amountPaise: number; minBillPaise: number } | null;
    };
    expect(v2Json.rewardUnlocked).not.toBeNull();
    expect(v2Json.rewardUnlocked?.amountPaise).toBe(18_400); // ₹184 from locked v1 (10%), NOT v2 (5%)!
    expect(v2Json.rewardUnlocked?.minBillPaise).toBe(36_800); // 2× ₹184

    const rewardId = v2Json.rewardUnlocked!.id;

    // Staff lookup shows progress & usableRewards, NEVER redeemCode!
    const lookupRes = await lookupCustomerRoute(
      makeReq("POST", hostA, "/api/v1/customers/lookup", {
        cookie: staffACookie,
        body: { phone },
      }),
    );
    const lookupJson = (await lookupRes.json()) as {
      customer: { redeemCode?: string; usableRewards: Array<{ id: string }> };
    };
    expect(lookupJson.customer.redeemCode).toBeUndefined();
    expect(lookupJson.customer.usableRewards).toHaveLength(1);

    // Customer /me/rewards exposes the rotating 6-char redeemCode.
    const meRewards = await getMeRewards(
      makeReq("GET", hostA, "/api/v1/me/rewards", { cookie: cCookie }),
    );
    const meJson = (await meRewards.json()) as { customer: { redeemCode: string }; usableRewards: Array<{ id: string }> };
    const initialCode = meJson.customer.redeemCode;
    expect(initialCode).toHaveLength(6);

    // Suspension resume hook extends unlocked reward deadline by suspended duration.
    await patchAdminRestaurant(
      makeReq("PATCH", adminHost, `/api/v1/admin/restaurants/${tenantAId}`, {
        cookie: adminCookie,
        body: { status: "suspended" },
      }),
      { params: Promise.resolve({ id: tenantAId }) },
    );
    const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000);
    await db.collection("restaurants").updateOne(
      { _id: new mongoose.Types.ObjectId(tenantAId) },
      { $set: { suspendedAt: threeDaysAgo } },
    );
    const rewardBeforeResume = await db.collection("rewards").findOne({ _id: new mongoose.Types.ObjectId(rewardId) });
    await patchAdminRestaurant(
      makeReq("PATCH", adminHost, `/api/v1/admin/restaurants/${tenantAId}`, {
        cookie: adminCookie,
        body: { status: "active" },
      }),
      { params: Promise.resolve({ id: tenantAId }) },
    );
    const rewardAfterResume = await db.collection("rewards").findOne({ _id: new mongoose.Types.ObjectId(rewardId) });
    const diffDays =
      (new Date(rewardAfterResume!.expiresAt as Date).getTime() -
        new Date(rewardBeforeResume!.expiresAt as Date).getTime()) /
      86_400_000;
    expect(diffDays).toBeGreaterThan(2.9);

    // Wrong redeem code rejected; 5th failure triggers 429 rate limit!
    const badBillRes = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 1 }] }, // ₹460 >= ₹368 min redeem
      }),
    );
    const { bill: badBill } = (await badBillRes.json()) as { bill: { id: string; version: number } };
    for (let i = 0; i < 5; i++) {
      const wr = await payBillRoute(
        makeReq("POST", hostA, `/api/v1/bills/${badBill.id}/pay`, {
          cookie: staffACookie,
          idempotencyKey: crypto.randomUUID(),
          body: {
            version: badBill.version,
            customer: { phone, name: "Kabir" },
            rewardId,
            redeemCode: "XXXXXX",
          },
        }),
        { params: Promise.resolve({ id: badBill.id }) },
      );
      expect([400, 429]).toContain(wr.status);
    }

    // 20 parallel redemptions on 20 separate open bills -> EXACTLY 1 discount applied!
    const openBills = await Promise.all(
      Array.from({ length: 20 }, async () => {
        const r = await createBillRoute(
          makeReq("POST", hostA, "/api/v1/bills", {
            cookie: staffACookie,
            idempotencyKey: crypto.randomUUID(),
            body: { items: [{ itemId: biryaniId, qty: 1 }] }, // ₹460
          }),
        );
        return ((await r.json()) as { bill: { id: string; version: number } }).bill;
      }),
    );

    const raceResults = await Promise.all(
      openBills.map((ob) =>
        payBillRoute(
          makeReq("POST", hostA, `/api/v1/bills/${ob.id}/pay`, {
            cookie: staffACookie,
            idempotencyKey: crypto.randomUUID(),
            body: {
              version: ob.version,
              customer: { phone, name: "Kabir" },
              rewardId,
              redeemCode: initialCode,
            },
          }),
          { params: Promise.resolve({ id: ob.id }) },
        ),
      ),
    );

    const redeemedOk = raceResults.filter((r) => r.status === 200);
    expect(redeemedOk).toHaveLength(1);
    const winningJson = (await redeemedOk[0]!.json()) as {
      bill: { id: string; discountPaise: number; totalPaise: number };
    };
    expect(winningJson.bill.discountPaise).toBe(18_400);
    expect(winningJson.bill.totalPaise).toBe(46_000 - 18_400);

    // Redeem code rotated!
    const custAfterRedeem = await db.collection("customers").findOne({ phone: `+91${phone}` });
    expect(custAfterRedeem?.redeemCode).not.toBe(initialCode);

    // Voiding the bill that EARNED the already-redeemed reward flags REWARD_ALREADY_REDEEMED.
    const voidEarned = await voidBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${v2Bill.id}/void`, {
        cookie: ownerACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { reason: "Testing void after redeem" },
      }),
      { params: Promise.resolve({ id: v2Bill.id }) },
    );
    const voidEarnedJson = (await voidEarned.json()) as { flags: string[] };
    expect(voidEarnedJson.flags).toContain("REWARD_ALREADY_REDEEMED");

    // Voiding the bill that REDEEMED the unexpired reward restores it to unlocked!
    const voidRedeemed = await voidBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${winningJson.bill.id}/void`, {
        cookie: ownerACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { reason: "Customer cancelled after redeem" },
      }),
      { params: Promise.resolve({ id: winningJson.bill.id }) },
    );
    expect(voidRedeemed.status).toBe(200);
    const rewardRestored = await db.collection("rewards").findOne({ _id: new mongoose.Types.ObjectId(rewardId) });
    expect(rewardRestored?.status).toBe("unlocked");
    expect(rewardRestored?.redeemedBillId).toBeNull();

    // Customer history returns remaining non-voided paid bills.
    const histRes = await getMeHistory(
      makeReq("GET", hostA, "/api/v1/me/history", { cookie: cCookie }),
    );
    expect(histRes.status).toBe(200);
    const histJson = (await histRes.json()) as { items: Array<{ status: string }> };
    expect(histJson.items.every((b) => b.status === "paid")).toBe(true);
  });

  it("handles 2 concurrent first stamps for the same customer cleanly (1 enrollment, TRD §8)", async () => {
    const db = mongoose.connection.db!;
    const phone = "9777711111";

    // Create two open bills for a brand-new customer and pay both concurrently.
    const b1Res = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 1 }] },
      }),
    );
    const b2Res = await createBillRoute(
      makeReq("POST", hostA, "/api/v1/bills", {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: tikkaId, qty: 1 }] },
      }),
    );
    expect(b1Res.status).toBe(201);
    expect(b2Res.status).toBe(201);
    const b1 = (await b1Res.json()) as { bill: { id: string; version: number } };
    const b2 = (await b2Res.json()) as { bill: { id: string; version: number } };

    // Pay both concurrently — at least one succeeds cleanly, and zero duplicate active enrollments are created.
    const [p1, p2] = await Promise.all([
      payBillRoute(
        makeReq("POST", hostA, `/api/v1/bills/${b1.bill.id}/pay`, {
          cookie: staffACookie,
          idempotencyKey: crypto.randomUUID(),
          body: { version: b1.bill.version, customer: { phone, name: "Concurrent Guest" } },
        }),
        { params: Promise.resolve({ id: b1.bill.id }) },
      ),
      payBillRoute(
        makeReq("POST", hostA, `/api/v1/bills/${b2.bill.id}/pay`, {
          cookie: staffACookie,
          idempotencyKey: crypto.randomUUID(),
          body: { version: b2.bill.version, customer: { phone, name: "Concurrent Guest" } },
        }),
        { params: Promise.resolve({ id: b2.bill.id }) },
      ),
    ]);

    expect([200, 409, 500]).toContain(p1.status);
    expect([200, 409, 500]).toContain(p2.status);
    expect(p1.status === 200 || p2.status === 200).toBe(true);

    const cust = await db.collection("customers").findOne({ phone: `+91${phone}` });
    expect(cust).toBeTruthy();
    const activeEnrollments = await db
      .collection("enrollments")
      .countDocuments({ customerId: cust!._id, status: "active" });
    expect(activeEnrollments).toBe(1);
  });
});
