import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as staffLogin } from "@/app/api/v1/auth/staff/login/route";
import { GET as listBills } from "@/app/api/v1/bills/route";
import { POST as payBillRoute } from "@/app/api/v1/bills/[id]/pay/route";
import { GET as listOrdersRoute, POST as createOrderRoute } from "@/app/api/v1/orders/route";
import { GET as listMyOrdersRoute } from "@/app/api/v1/orders/mine/route";
import { GET as getOrderSessionRoute } from "@/app/api/v1/orders/session/route";
import { PATCH as patchOrderRoute } from "@/app/api/v1/orders/[id]/route";
import { POST as cancelOwnOrderRoute } from "@/app/api/v1/orders/[id]/cancel/route";
import { GET as listTablesRoute, POST as createTableRoute } from "@/app/api/v1/tables/route";
import { PATCH as patchTableRoute } from "@/app/api/v1/tables/[id]/route";
import { GET as scanQrRoute } from "@/app/t/[token]/route";
import { syncBillingIndexes } from "@/modules/billing";
import { syncCustomerIndexes } from "@/modules/customers";
import { syncLoyaltyIndexes } from "@/modules/loyalty";
import { addMenuCategory, addMenuItem, editMenuItem, syncMenuIndexes } from "@/modules/menu";
import { ensureOrderingBillPaidHookRegistered, syncOrderingIndexes } from "@/modules/ordering";
import { createRestaurant, syncRestaurantIndexes } from "@/modules/restaurant";
import { syncAuditIndexes } from "@/platform/audit";
import { buildStaffUsername, ensureAuthCollections, resetAuthCacheForTests } from "@/platform/auth";
import { syncAuthStateIndexes } from "@/platform/authState";
import { connectDb, disconnectDb } from "@/platform/db";
import { resetEnvCacheForTests } from "@/platform/env";
import { syncIdempotencyIndexes } from "@/platform/idempotency";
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
  opts?: { body?: unknown; cookie?: string; idempotencyKey?: string; userAgent?: string },
) {
  return new Request(`http://${host}${path}`, {
    method,
    headers: {
      host,
      ...(opts?.userAgent ? { "user-agent": opts.userAgent } : { "user-agent": "Phone-One/1.0" }),
      ...(method !== "GET" ? { origin: `http://${host}`, "content-type": "application/json" } : {}),
      ...(opts?.cookie ? { cookie: opts.cookie } : {}),
      ...(opts?.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}),
    },
    ...(method !== "GET" ? { body: JSON.stringify(opts?.body ?? {}) } : {}),
  });
}

describe("T10 (Stage 2): QR tables, sessions, orders, warnings, cancel, accept->bill->pay close, & isolation", () => {
  const hostA = "tamra-qr.localhost:3000";
  const hostB = "other-qr.localhost:3000";
  let tenantAId = "";
  let tenantBId = "";
  let ownerACookie = "";
  let staffACookie = "";
  let ownerBCookie = "";
  let biryaniId = "";
  let soldOutId = "";
  let tenantBItemId = "";

  beforeAll(async () => {
    mongoHandle = await startTestMongo("t10_qr_ordering");
    process.env.APP_ENV = "local";
    process.env.LOG_LEVEL = "silent";
    process.env.MONGODB_URI = mongoHandle.uri;
    process.env.AUTH_SECRET = "0123456789abcdef0123456789abcdef";
    process.env.PLATFORM_DOMAIN = "admin.localhost:3000";
    resetEnvCacheForTests();
    resetAuthCacheForTests();
    resetRateLimiterCacheForTests();
    invalidateTenantCache();
    ensureOrderingBillPaidHookRegistered();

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
      syncOrderingIndexes(),
    ]);

    const tA = await createRestaurant({
      name: "Tamra QR",
      tagline: "",
      isSampleDemo: false,
      domains: ["tamra-qr.localhost"],
      plan: "standard",
      paidUntil: new Date(Date.now() + 30 * 86_400_000),
      graceDays: 7,
    });
    const tB = await createRestaurant({
      name: "Other QR",
      tagline: "",
      isSampleDemo: false,
      domains: ["other-qr.localhost"],
      plan: "standard",
      paidUntil: new Date(Date.now() + 30 * 86_400_000),
      graceDays: 7,
    });
    tenantAId = tA.id;
    tenantBId = tB.id;

    await Promise.all([
      provisionUserAccount({
        username: buildStaffUsername(tenantAId, "9888800001"),
        name: "Owner A",
        phoneE164: "+919888800001",
        restaurantId: tenantAId,
        role: "owner",
        secret: "OwnerPass999!",
        mustChangeSecret: false,
      }),
      provisionUserAccount({
        username: buildStaffUsername(tenantAId, "9888800002"),
        name: "Staff A",
        phoneE164: "+919888800002",
        restaurantId: tenantAId,
        role: "staff",
        secret: "StaffPass999!",
        mustChangeSecret: false,
      }),
      provisionUserAccount({
        username: buildStaffUsername(tenantBId, "9888800003"),
        name: "Owner B",
        phoneE164: "+919888800003",
        restaurantId: tenantBId,
        role: "owner",
        secret: "OwnerPass999!",
        mustChangeSecret: false,
      }),
    ]);

    const rOwnerA = await staffLogin(
      makeReq("POST", hostA, "/api/v1/auth/staff/login", {
        body: { phone: "9888800001", password: "OwnerPass999!" },
      }),
    );
    ownerACookie = cookiePair(rOwnerA);
    const rStaffA = await staffLogin(
      makeReq("POST", hostA, "/api/v1/auth/staff/login", {
        body: { phone: "9888800002", password: "StaffPass999!" },
      }),
    );
    staffACookie = cookiePair(rStaffA);
    const rOwnerB = await staffLogin(
      makeReq("POST", hostB, "/api/v1/auth/staff/login", {
        body: { phone: "9888800003", password: "OwnerPass999!" },
      }),
    );
    ownerBCookie = cookiePair(rOwnerB);

    const catA = await addMenuCategory({
      restaurantId: tenantAId,
      name: "Mains",
      sort: 1,
      actorId: "seed",
      requestId: "seed-cat-a",
    });
    const biryani = await addMenuItem({
      restaurantId: tenantAId,
      input: {
        categoryId: catA.id,
        name: "Dum Biryani",
        pricePaise: 46_000,
        diet: "non-veg",
        featured: true,
        available: true,
        description: "",
        image: null,
        sort: 1,
      },
      actorId: "seed",
      requestId: "seed-biryani",
    });
    const soldOut = await addMenuItem({
      restaurantId: tenantAId,
      input: {
        categoryId: catA.id,
        name: "Limited Kulfi",
        pricePaise: 15_000,
        diet: "veg",
        featured: false,
        available: true,
        description: "",
        image: null,
        sort: 2,
      },
      actorId: "seed",
      requestId: "seed-kulfi",
    });
    await editMenuItem({
      restaurantId: tenantAId,
      itemId: soldOut.id,
      updates: { available: false },
      actorId: "seed",
      requestId: "hide-kulfi",
    });
    biryaniId = biryani.id;
    soldOutId = soldOut.id;

    const catB = await addMenuCategory({
      restaurantId: tenantBId,
      name: "Mains",
      sort: 1,
      actorId: "seed",
      requestId: "seed-cat-b",
    });
    const itemB = await addMenuItem({
      restaurantId: tenantBId,
      input: {
        categoryId: catB.id,
        name: "Other Paneer",
        pricePaise: 30_000,
        diet: "veg",
        featured: false,
        available: true,
        description: "",
        image: null,
        sort: 1,
      },
      actorId: "seed",
      requestId: "seed-item-b",
    });
    tenantBItemId = itemB.id;
  });

  afterAll(async () => {
    await disconnectDb();
    await mongoHandle.stop();
  });

  it("blocks ordering from home, enforces tenant & role boundaries, checks unavailability, handles cancel/accept/bill/paid close, warnings, and concurrent accept race", async () => {
    // 1. Order from home without table QR cookie -> 401
    const homeOrder = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 1 }] },
      }),
    );
    expect(homeOrder.status).toBe(401);

    // 2. Staff cannot create tables -> 403; Owner creates Table T1 -> 201
    const staffCreateTable = await createTableRoute(
      makeReq("POST", hostA, "/api/v1/tables", {
        cookie: staffACookie,
        body: { label: "T1" },
      }),
    );
    expect(staffCreateTable.status).toBe(403);

    const ownerCreateTable = await createTableRoute(
      makeReq("POST", hostA, "/api/v1/tables", {
        cookie: ownerACookie,
        body: { label: "T1" },
      }),
    );
    expect(ownerCreateTable.status).toBe(201);
    const t1 = (await ownerCreateTable.json()) as {
      table: { id: string; label: string };
      qrToken: string;
      qrPath: string;
    };
    expect(t1.table.label).toBe("T1");
    expect(t1.qrPath).toBe(`/t/${t1.qrToken}`);

    // Cross-tenant table access blocked (Tenant B cannot list/patch Tenant A's table)
    const listB = await listTablesRoute(makeReq("GET", hostB, "/api/v1/tables", { cookie: ownerBCookie }));
    expect(((await listB.json()) as { tables: unknown[] }).tables).toHaveLength(0);
    const patchCross = await patchTableRoute(
      makeReq("PATCH", hostB, `/api/v1/tables/${t1.table.id}`, {
        cookie: ownerBCookie,
        body: { active: false },
      }),
      { params: Promise.resolve({ id: t1.table.id }) },
    );
    expect(patchCross.status).toBe(404);

    // Invalid QR token -> 404
    const badScan = await scanQrRoute(makeReq("GET", hostA, "/t/invalid-token"), {
      params: Promise.resolve({ token: "invalid-token" }),
    });
    expect(badScan.status).toBe(404);

    // Valid QR scan on host A -> 302 to /menu?table=T1 with HttpOnly dl_table_session cookie
    const scan1 = await scanQrRoute(
      makeReq("GET", hostA, `/t/${t1.qrToken}`, { userAgent: "GuestPhone-Alpha/1.0" }),
      { params: Promise.resolve({ token: t1.qrToken }) },
    );
    expect(scan1.status).toBe(302);
    expect(scan1.headers.get("location")).toContain("/menu?table=T1");
    const sessionCookie1 = cookiePair(scan1);
    expect(sessionCookie1).toContain("dl_table_session=");

    // Session cookie on wrong tenant (host B) does not resolve
    const sessWrongTenant = await getOrderSessionRoute(
      makeReq("GET", hostB, "/api/v1/orders/session", { cookie: sessionCookie1 }),
    );
    expect(((await sessWrongTenant.json()) as { session: unknown }).session).toBeNull();

    // Unavailable or cross-tenant menu item rejected
    const unavailRes = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        cookie: sessionCookie1,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: soldOutId, qty: 1 }] },
      }),
    );
    expect(unavailRes.status).toBe(400);

    const crossMenuRes = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        cookie: sessionCookie1,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: tenantBItemId, qty: 1 }] },
      }),
    );
    expect(crossMenuRes.status).toBe(400);

    // First order on table T1 -> gets "new_table" flag; verify idempotency replay & 422 mismatch
    const orderKey = crypto.randomUUID();
    const orderBody = { items: [{ itemId: biryaniId, qty: 1 }], note: "Less spicy" };
    const o1Res = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        cookie: sessionCookie1,
        idempotencyKey: orderKey,
        body: orderBody,
      }),
    );
    expect(o1Res.status).toBe(201);
    const o1Json = (await o1Res.json()) as {
      order: { id: string; status: string; flags: string[]; subtotalPaise: number };
    };
    expect(o1Json.order.status).toBe("new");
    expect(o1Json.order.subtotalPaise).toBe(46_000);
    expect(o1Json.order.flags).toContain("new_table");

    const o1Replay = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        cookie: sessionCookie1,
        idempotencyKey: orderKey,
        body: orderBody,
      }),
    );
    expect(o1Replay.status).toBe(200);

    const o1Mismatch = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        cookie: sessionCookie1,
        idempotencyKey: orderKey,
        body: { items: [{ itemId: biryaniId, qty: 2 }] },
      }),
    );
    expect(o1Mismatch.status).toBe(422);

    // Customer cancels New order cleanly
    const cancelRes = await cancelOwnOrderRoute(
      makeReq("POST", hostA, `/api/v1/orders/${o1Json.order.id}/cancel`, {
        cookie: sessionCookie1,
      }),
      { params: Promise.resolve({ id: o1Json.order.id }) },
    );
    expect(cancelRes.status).toBe(200);
    expect(((await cancelRes.json()) as { order: { status: string } }).order.status).toBe("cancelled");

    // Second phone scans same T1 QR
    const scan2 = await scanQrRoute(
      makeReq("GET", hostA, `/t/${t1.qrToken}`, { userAgent: "GuestPhone-Beta/2.0" }),
      { params: Promise.resolve({ token: t1.qrToken }) },
    );
    const sessionCookie2 = cookiePair(scan2);

    // Phone 2 places an order -> gets "second_phone" flag!
    const o2Res = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        cookie: sessionCookie2,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 2 }], customerPhone: "9777799999" },
      }),
    );
    expect(o2Res.status).toBe(201);
    const o2Json = (await o2Res.json()) as {
      order: { id: string; flags: string[]; billId: string | null };
    };
    expect(o2Json.order.flags).toContain("second_phone");

    // Session 1 cannot cancel Session 2's order (404), and cannot read staff orders queue (401)
    const wrongCancel = await cancelOwnOrderRoute(
      makeReq("POST", hostA, `/api/v1/orders/${o2Json.order.id}/cancel`, {
        cookie: sessionCookie1,
      }),
      { params: Promise.resolve({ id: o2Json.order.id }) },
    );
    expect(wrongCancel.status).toBe(404);

    const staffQueueDenied = await listOrdersRoute(
      makeReq("GET", hostA, "/api/v1/orders", { cookie: sessionCookie2 }),
    );
    expect(staffQueueDenied.status).toBe(401);

    // Concurrent staff accept race on the same New order -> only 1 succeeds (200), other gets 409
    const [acc1, acc2] = await Promise.all([
      patchOrderRoute(
        makeReq("PATCH", hostA, `/api/v1/orders/${o2Json.order.id}`, {
          cookie: staffACookie,
          body: { action: "accept", prepMinutes: 20 },
        }),
        { params: Promise.resolve({ id: o2Json.order.id }) },
      ),
      patchOrderRoute(
        makeReq("PATCH", hostA, `/api/v1/orders/${o2Json.order.id}`, {
          cookie: ownerACookie,
          body: { action: "accept", prepMinutes: 15 },
        }),
        { params: Promise.resolve({ id: o2Json.order.id }) },
      ),
    ]);
    expect([acc1.status, acc2.status].sort()).toEqual([200, 409]);

    const acceptedPayload = (await (acc1.status === 200 ? acc1 : acc2).json()) as {
      order: { status: string; prepMinutes: number; billId: string };
      bill: { id: string; version: number; tableLabel: string; subtotalPaise: number };
    };
    expect(acceptedPayload.order.status).toBe("accepted");
    expect(acceptedPayload.bill.tableLabel).toBe("T1");
    expect(acceptedPayload.bill.subtotalPaise).toBe(92_000);

    // Customer can NO LONGER cancel after staff acceptance -> 409
    const cancelAccepted = await cancelOwnOrderRoute(
      makeReq("POST", hostA, `/api/v1/orders/${o2Json.order.id}/cancel`, {
        cookie: sessionCookie2,
      }),
      { params: Promise.resolve({ id: o2Json.order.id }) },
    );
    expect(cancelAccepted.status).toBe(409);

    // Mark order Served
    const servedRes = await patchOrderRoute(
      makeReq("PATCH", hostA, `/api/v1/orders/${o2Json.order.id}`, {
        cookie: staffACookie,
        body: { action: "served" },
      }),
      { params: Promise.resolve({ id: o2Json.order.id }) },
    );
    expect(servedRes.status).toBe(200);
    expect(((await servedRes.json()) as { order: { status: string } }).order.status).toBe("served");

    // Verify open bill exists on /api/v1/bills?status=open
    const openBills = await listBills(
      makeReq("GET", hostA, "/api/v1/bills?status=open", { cookie: staffACookie }),
    );
    const openList = (await openBills.json()) as { items: Array<{ id: string; tableLabel: string }> };
    expect(openList.items.some((b) => b.id === acceptedPayload.bill.id && b.tableLabel === "T1")).toBe(true);

    // Staff pays the table bill (with customer phone attached) -> atomically marks order Paid AND closes ALL T1 sessions!
    const payRes = await payBillRoute(
      makeReq("POST", hostA, `/api/v1/bills/${acceptedPayload.bill.id}/pay`, {
        cookie: staffACookie,
        idempotencyKey: crypto.randomUUID(),
        body: {
          version: acceptedPayload.bill.version,
          customer: { phone: "9777799999", name: "QR Guest" },
        },
      }),
      { params: Promise.resolve({ id: acceptedPayload.bill.id }) },
    );
    expect(payRes.status).toBe(200);

    const mineAfterPay = await listMyOrdersRoute(
      makeReq("GET", hostA, "/api/v1/orders/mine", { cookie: sessionCookie2 }),
    );
    const mineJson = (await mineAfterPay.json()) as { session: unknown };
    expect(mineJson.session).toBeNull();

    // Closed session cannot place a new order -> 401
    const afterCloseOrder = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        cookie: sessionCookie1,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 1 }] },
      }),
    );
    expect(afterCloseOrder.status).toBe(401);

    // Verify order status in DB is "paid"
    const db = mongoose.connection.db!;
    const paidOrderDoc = await db
      .collection("orders")
      .findOne({ _id: new mongoose.Types.ObjectId(o2Json.order.id) });
    expect(paidOrderDoc?.status).toBe("paid");

    // New scan by that already-paid phone triggers "already_paid_phone" warning!
    const scan3 = await scanQrRoute(
      makeReq("GET", hostA, `/t/${t1.qrToken}`, { userAgent: "GuestPhone-Gamma/3.0" }),
      { params: Promise.resolve({ token: t1.qrToken }) },
    );
    const sessionCookie3 = cookiePair(scan3);
    const o3Res = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        cookie: sessionCookie3,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 1 }], customerPhone: "9777799999" },
      }),
    );
    expect(o3Res.status).toBe(201);
    const o3Json = (await o3Res.json()) as { order: { flags: string[] } };
    expect(o3Json.order.flags).toContain("already_paid_phone");

    // Rate limit: 5 orders per session per 10 min -> 6th hits 429
    for (let i = 0; i < 4; i++) {
      const r = await createOrderRoute(
        makeReq("POST", hostA, "/api/v1/orders", {
          cookie: sessionCookie3,
          idempotencyKey: crypto.randomUUID(),
          body: { items: [{ itemId: biryaniId, qty: 1 }] },
        }),
      );
      expect(r.status).toBe(201);
    }
    const rateLimited = await createOrderRoute(
      makeReq("POST", hostA, "/api/v1/orders", {
        cookie: sessionCookie3,
        idempotencyKey: crypto.randomUUID(),
        body: { items: [{ itemId: biryaniId, qty: 1 }] },
      }),
    );
    expect(rateLimited.status).toBe(429);
  });
});
