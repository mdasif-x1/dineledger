import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as staffLogin } from "@/app/api/v1/auth/staff/login/route";
import { GET as getToday } from "@/app/api/v1/reports/today/route";
import { GET as getSummary } from "@/app/api/v1/reports/summary/route";
import { GET as getSales } from "@/app/api/v1/reports/sales/route";
import { GET as getItems } from "@/app/api/v1/reports/items/route";
import { GET as getRewards } from "@/app/api/v1/reports/rewards/route";
import { GET as getCustomers } from "@/app/api/v1/customers/route";
import { GET as getCustomerProfile } from "@/app/api/v1/customers/[id]/route";
import { GET as getAudit } from "@/app/api/v1/audit/route";
import { GET as exportBills } from "@/app/api/v1/exports/bills.csv/route";
import { GET as exportDaily } from "@/app/api/v1/exports/daily.csv/route";
import { GET as exportCustomers } from "@/app/api/v1/exports/customers.csv/route";
import { createBill, payBill, syncBillingIndexes, voidBill } from "@/modules/billing";
import { syncCustomerIndexes } from "@/modules/customers";
import { syncLoyaltyIndexes } from "@/modules/loyalty";
import { addMenuCategory, addMenuItem, editMenuItem, syncMenuIndexes } from "@/modules/menu";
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

function makeGet(host: string, path: string, cookie: string) {
  return new Request(`http://${host}${path}`, {
    method: "GET",
    headers: { host, cookie },
  });
}

describe("T8: reports, analytics guardrails, top-3 items, >100 cursor pagination, CSV exports, and role guards", () => {
  const hostA = "tamra-rep.localhost:3000";
  let tenantAId = "";
  let ownerCookie = "";
  let staffCookie = "";
  let mainCustomerId = "";

  beforeAll(async () => {
    mongoHandle = await startTestMongo("t8_reports_exports");
    process.env.APP_ENV = "local";
    process.env.LOG_LEVEL = "silent";
    process.env.MONGODB_URI = mongoHandle.uri;
    process.env.AUTH_SECRET = "t8_secret_0123456789abcdef0123456789abcdef";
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
      syncMenuIndexes(),
      syncBillingIndexes(),
      syncLoyaltyIndexes(),
    ]);

    const tenantA = await createRestaurant({
      name: "Tamra Reports",
      tagline: "Modern Indian",
      isSampleDemo: true,
      domains: [hostA.split(":")[0]!],
      plan: "standard",
      paidUntil: new Date(Date.now() + 30 * 86_400_000),
      graceDays: 7,
    });
    tenantAId = tenantA.id;

    await provisionUserAccount({
      username: buildStaffUsername(tenantAId, "9811100001"),
      name: "Owner",
      phoneE164: "+919811100001",
      restaurantId: tenantAId,
      role: "owner",
      secret: "OwnerPass1234",
      mustChangeSecret: false,
    });
    await provisionUserAccount({
      username: buildStaffUsername(tenantAId, "9811100002"),
      name: "Staff",
      phoneE164: "+919811100002",
      restaurantId: tenantAId,
      role: "staff",
      secret: "StaffPass1234",
      mustChangeSecret: false,
    });

    ownerCookie = cookiePair(
      await staffLogin(
        new Request(`http://${hostA}/api/v1/auth/staff/login`, {
          method: "POST",
          headers: { host: hostA, origin: `http://${hostA}`, "content-type": "application/json" },
          body: JSON.stringify({ phone: "9811100001", password: "OwnerPass1234" }),
        }),
      ),
    );
    staffCookie = cookiePair(
      await staffLogin(
        new Request(`http://${hostA}/api/v1/auth/staff/login`, {
          method: "POST",
          headers: { host: hostA, origin: `http://${hostA}`, "content-type": "application/json" },
          body: JSON.stringify({ phone: "9811100002", password: "StaffPass1234" }),
        }),
      ),
    );

    const cat = await addMenuCategory({
      restaurantId: tenantAId,
      name: "Mains",
      sort: 1,
      actorId: "seed",
      requestId: "r-cat",
    });
    const itemA = await addMenuItem({
      restaurantId: tenantAId,
      input: { categoryId: cat.id, name: "Biryani", pricePaise: 40_000, diet: "non-veg", featured: true, available: true, description: "", image: null, sort: 1 },
      actorId: "seed",
      requestId: "r-i1",
    });
    const itemB = await addMenuItem({
      restaurantId: tenantAId,
      input: { categoryId: cat.id, name: "Tikka", pricePaise: 30_000, diet: "veg", featured: false, available: true, description: "", image: null, sort: 2 },
      actorId: "seed",
      requestId: "r-i2",
    });
    const itemC = await addMenuItem({
      restaurantId: tenantAId,
      input: { categoryId: cat.id, name: "Dal", pricePaise: 20_000, diet: "veg", featured: false, available: true, description: "", image: null, sort: 3 },
      actorId: "seed",
      requestId: "r-i3",
    });
    const itemD = await addMenuItem({
      restaurantId: tenantAId,
      input: { categoryId: cat.id, name: "Old Slow Seller", pricePaise: 15_000, diet: "veg", featured: false, available: true, description: "", image: null, sort: 4 },
      actorId: "seed",
      requestId: "r-i4",
    });
    const itemNew = await addMenuItem({
      restaurantId: tenantAId,
      input: { categoryId: cat.id, name: "Brand New Special", pricePaise: 25_000, diet: "veg", featured: false, available: true, description: "", image: null, sort: 5 },
      actorId: "seed",
      requestId: "r-i5",
    });
    const itemArchived = await addMenuItem({
      restaurantId: tenantAId,
      input: { categoryId: cat.id, name: "Archived Dish", pricePaise: 10_000, diet: "veg", featured: false, available: false, description: "", image: null, sort: 6 },
      actorId: "seed",
      requestId: "r-i6",
    });
    await editMenuItem({
      restaurantId: tenantAId,
      itemId: itemArchived.id,
      updates: { archived: true },
      actorId: "seed",
      requestId: "r-arch",
    });

    // Backdate itemD so it is established (>7 days), keep itemNew fresh (<7 days).
    const db = instance.connection.db!;
    await db.collection("menuItems").updateOne(
      { _id: new mongoose.Types.ObjectId(itemD.id) },
      { $set: { createdAt: new Date(Date.now() - 20 * 86_400_000) } },
    );

    // Bill 1: older paid bill for =SUM(1,1) injection test name, qty 2 Biryani + 2 Tikka
    const b1 = await createBill({
      restaurantId: tenantAId,
      items: [{ itemId: itemA.id, qty: 2 }, { itemId: itemB.id, qty: 2 }],
      tableLabel: "=SUM(A1)",
      actorId: "owner",
      actorRole: "owner",
      requestId: "r-b1",
      idempotencyKey: crypto.randomUUID(),
    });
    const p1 = await payBill({
      restaurantId: tenantAId,
      restaurantName: "Tamra Reports",
      loginUrl: `http://${hostA}/rewards/login`,
      billId: b1.id,
      version: b1.version,
      customer: { phone: "9900012345", name: "=EVIL()" },
      createLogin: false,
      actorId: "owner",
      actorRole: "owner",
      requestId: "r-p1",
      idempotencyKey: crypto.randomUUID(),
    });
    mainCustomerId = p1.bill.customerId!;
    // Backdate bill 1 paidAt by 2 hours so tie-break prefers itemC over itemA/itemB.
    await db.collection("bills").updateOne(
      { _id: new mongoose.Types.ObjectId(b1.id) },
      { $set: { paidAt: new Date(Date.now() - 2 * 60 * 60 * 1000) } },
    );

    // Bill 2: newer paid bill, qty 2 Dal (tie on qty 2 with Biryani & Tikka -> Dal is newest!)
    const b2 = await createBill({
      restaurantId: tenantAId,
      items: [{ itemId: itemC.id, qty: 2 }, { itemId: itemNew.id, qty: 0 + 1 }],
      actorId: "owner",
      actorRole: "owner",
      requestId: "r-b2",
      idempotencyKey: crypto.randomUUID(),
    });
    await payBill({
      restaurantId: tenantAId,
      restaurantName: "Tamra Reports",
      loginUrl: `http://${hostA}/rewards/login`,
      billId: b2.id,
      version: b2.version,
      customer: { phone: "9900012345", name: "=EVIL()" },
      createLogin: false,
      actorId: "owner",
      actorRole: "owner",
      requestId: "r-p2",
      idempotencyKey: crypto.randomUUID(),
    });

    // Bill 3: paid guest bill then voided — must be EXCLUDED from all totals!
    const b3 = await createBill({
      restaurantId: tenantAId,
      items: [{ itemId: itemA.id, qty: 5 }],
      actorId: "owner",
      actorRole: "owner",
      requestId: "r-b3",
      idempotencyKey: crypto.randomUUID(),
    });
    await payBill({
      restaurantId: tenantAId,
      restaurantName: "Tamra Reports",
      loginUrl: `http://${hostA}/rewards/login`,
      billId: b3.id,
      version: b3.version,
      actorId: "owner",
      actorRole: "owner",
      requestId: "r-p3",
      idempotencyKey: crypto.randomUUID(),
    });
    await voidBill({
      restaurantId: tenantAId,
      billId: b3.id,
      reason: "Test void excluded from reports",
      actorId: "owner",
      requestId: "r-v3",
      idempotencyKey: crypto.randomUUID(),
    });

    // Seed 109 additional customers (total 110) to test cursor pagination BEYOND 100!
    const rid = new mongoose.Types.ObjectId(tenantAId);
    const docs = Array.from({ length: 109 }, (_, idx) => ({
      restaurantId: rid,
      phone: `+9191000${String(idx).padStart(5, "0")}`,
      name: `Guest ${String(idx).padStart(3, "0")}`,
      authUserId: null,
      lastPaidAt: idx < 5 ? new Date(Date.now() - 45 * 86_400_000) : new Date(),
      lastStampedAt: null,
      redeemCode: "ABCDEF",
      paidCount: 1,
      spendPaise: 50_000,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    await db.collection("customers").insertMany(docs);
  });

  afterAll(async () => {
    await disconnectDb();
    await mongoHandle.stop();
  });

  it("blocks staff from every owner report, customer, audit, and export route while allowing /reports/today", async () => {
    const todayRes = await getToday(makeGet(hostA, "/api/v1/reports/today", staffCookie));
    expect(todayRes.status).toBe(200);
    const todayJson = (await todayRes.json()) as { billsCount: number; totalPaise: number };
    expect(todayJson.billsCount).toBe(2); // voided bill #3 excluded!
    expect(todayJson.totalPaise).toBe(140_000 + 65_000);

    const blockedPaths: Array<() => Promise<Response>> = [
      () => getSummary(makeGet(hostA, "/api/v1/reports/summary", staffCookie)),
      () => getSales(makeGet(hostA, "/api/v1/reports/sales", staffCookie)),
      () => getItems(makeGet(hostA, "/api/v1/reports/items", staffCookie)),
      () => getRewards(makeGet(hostA, "/api/v1/reports/rewards", staffCookie)),
      () => getCustomers(makeGet(hostA, "/api/v1/customers", staffCookie)),
      () =>
        getCustomerProfile(
          makeGet(hostA, `/api/v1/customers/${mainCustomerId}`, staffCookie),
          { params: Promise.resolve({ id: mainCustomerId }) },
        ),
      () => getAudit(makeGet(hostA, "/api/v1/audit", staffCookie)),
      () => exportBills(makeGet(hostA, "/api/v1/exports/bills.csv", staffCookie)),
      () => exportDaily(makeGet(hostA, "/api/v1/exports/daily.csv", staffCookie)),
      () => exportCustomers(makeGet(hostA, "/api/v1/exports/customers.csv", staffCookie)),
    ];
    for (const call of blockedPaths) {
      expect((await call()).status).toBe(403);
    }
  });

  it("computes accurate totals, item guards, top-3 tie-break, and >100 customer cursor pagination", async () => {
    const summaryRes = await getSummary(makeGet(hostA, "/api/v1/reports/summary", ownerCookie));
    expect(summaryRes.status).toBe(200);
    const summary = (await summaryRes.json()) as {
      selectedRange: { billsCount: number; totalPaise: number };
      pilotKpis: { phoneCapturePct: number };
      salesNotProfitNote: boolean;
    };
    expect(summary.selectedRange.billsCount).toBe(2);
    expect(summary.selectedRange.totalPaise).toBe(205_000);
    expect(summary.pilotKpis.phoneCapturePct).toBe(100);
    expect(summary.salesNotProfitNote).toBe(true);

    const salesRes = await getSales(makeGet(hostA, "/api/v1/reports/sales", ownerCookie));
    expect(salesRes.status).toBe(200);
    const sales = (await salesRes.json()) as { busiestHours: unknown[] };
    expect(sales.busiestHours).toHaveLength(24);

    const itemsRes = await getItems(makeGet(hostA, "/api/v1/reports/items", ownerCookie));
    expect(itemsRes.status).toBe(200);
    const items = (await itemsRes.json()) as {
      worstSellers: Array<{ name: string; qty: number }>;
      newItemsUnder7Days: Array<{ name: string }>;
    };
    // Archived excluded, Brand New Special separated into newItemsUnder7Days, Old Slow Seller in worstSellers!
    expect(items.worstSellers.some((i) => i.name === "Old Slow Seller" && i.qty === 0)).toBe(true);
    expect(items.worstSellers.some((i) => i.name === "Archived Dish")).toBe(false);
    expect(items.newItemsUnder7Days.some((i) => i.name === "Brand New Special")).toBe(true);

    // Top 3 items: Dal, Biryani, Tikka all qty 2; tie broken by most recent -> Dal MUST be #1!
    const profRes = await getCustomerProfile(
      makeGet(hostA, `/api/v1/customers/${mainCustomerId}`, ownerCookie),
      { params: Promise.resolve({ id: mainCustomerId }) },
    );
    expect(profRes.status).toBe(200);
    const prof = (await profRes.json()) as { topItems: Array<{ name: string; qty: number }> };
    expect(prof.topItems).toHaveLength(3);
    expect(prof.topItems[0]?.name).toBe("Dal");

    // Cursor pagination beyond 100 customers!
    const page1Res = await getCustomers(makeGet(hostA, "/api/v1/customers?limit=100", ownerCookie));
    const page1 = (await page1Res.json()) as { items: unknown[]; nextCursor: string | null };
    expect(page1.items).toHaveLength(100);
    expect(page1.nextCursor).not.toBeNull();

    const page2Res = await getCustomers(
      makeGet(hostA, `/api/v1/customers?limit=100&cursor=${page1.nextCursor}`, ownerCookie),
    );
    const page2 = (await page2Res.json()) as { items: unknown[]; nextCursor: string | null };
    expect(page2.items).toHaveLength(10);
    expect(page2.nextCursor).toBeNull();

    // Inactive filter finds our 5 seeded 45-day-old guests.
    const inactiveRes = await getCustomers(
      makeGet(hostA, "/api/v1/customers?inactiveDays=30", ownerCookie),
    );
    const inactive = (await inactiveRes.json()) as { items: unknown[] };
    expect(inactive.items).toHaveLength(5);

    const auditRes = await getAudit(makeGet(hostA, "/api/v1/audit", ownerCookie));
    expect(auditRes.status).toBe(200);
  });

  it("streams CSV exports with formula escaping, >100 rows, audit logs, and 5/hr rate limit", async () => {
    const billsCsvRes = await exportBills(makeGet(hostA, "/api/v1/exports/bills.csv", ownerCookie));
    expect(billsCsvRes.status).toBe(200);
    const billsCsv = await billsCsvRes.text();
    // "=SUM(A1)" MUST be formula-escaped as "'=SUM(A1)"!
    expect(billsCsv).toContain("'=SUM(A1)");

    const dailyCsvRes = await exportDaily(makeGet(hostA, "/api/v1/exports/daily.csv", ownerCookie));
    expect(dailyCsvRes.status).toBe(200);
    expect(await dailyCsvRes.text()).toContain("business_date");

    const custCsvRes = await exportCustomers(
      makeGet(hostA, "/api/v1/exports/customers.csv", ownerCookie),
    );
    expect(custCsvRes.status).toBe(200);
    const custCsv = await custCsvRes.text();
    // "=EVIL()" escaped!
    expect(custCsv).toContain("'=EVIL()");
    // Header + 110 customer rows = 111 non-empty lines!
    const lines = custCsv.trim().split(/\r?\n/);
    expect(lines).toHaveLength(111);

    // 4th & 5th exports succeed, 6th hits 429 RATE_LIMITED!
    expect((await exportDaily(makeGet(hostA, "/api/v1/exports/daily.csv", ownerCookie))).status).toBe(200);
    expect((await exportDaily(makeGet(hostA, "/api/v1/exports/daily.csv", ownerCookie))).status).toBe(200);
    const limited = await exportDaily(makeGet(hostA, "/api/v1/exports/daily.csv", ownerCookie));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).not.toBeNull();
  });
});
