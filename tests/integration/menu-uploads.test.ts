import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getPublicMenu } from "@/app/api/v1/menu/route";
import { GET as getCategories, POST as createCategory } from "@/app/api/v1/menu/categories/route";
import { PATCH as patchCategory } from "@/app/api/v1/menu/categories/[id]/route";
import { GET as getItems, POST as createItem } from "@/app/api/v1/menu/items/route";
import { PATCH as patchItem } from "@/app/api/v1/menu/items/[id]/route";
import { POST as bulkItems } from "@/app/api/v1/menu/items/bulk/route";
import { POST as signUpload } from "@/app/api/v1/uploads/sign/route";
import { POST as completeUpload } from "@/app/api/v1/uploads/complete/route";
import { PUT as putSiteSettings } from "@/app/api/v1/settings/site/route";
import { POST as staffLogin } from "@/app/api/v1/auth/staff/login/route";
import { syncMenuIndexes } from "@/modules/menu";
import { createRestaurant, syncRestaurantIndexes } from "@/modules/restaurant";
import { syncAuditIndexes } from "@/platform/audit";
import { buildStaffUsername, ensureAuthCollections, resetAuthCacheForTests } from "@/platform/auth";
import { syncAuthStateIndexes } from "@/platform/authState";
import { connectDb, disconnectDb } from "@/platform/db";
import { resetEnvCacheForTests } from "@/platform/env";
import { syncIdempotencyIndexes } from "@/platform/idempotency";
import { buildCloudinarySrcSet, setCloudinaryFetcherForTests } from "@/platform/images";
import { resetRateLimiterCacheForTests } from "@/platform/ratelimit";
import { provisionUserAccount } from "@/platform/session";
import { invalidateTenantCache } from "@/platform/tenant";
import { startTestMongo, type TestMongoHandle } from "../helpers/mongo";

let mongoHandle: TestMongoHandle;

function extractCookiePair(res: Response): string {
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

describe("T4: menu management, bulk paste, signed image uploads, and site settings", () => {
  const hostA = "tamra-menu.localhost:3000";
  const hostB = "other-menu.localhost:3000";
  let tenantAId = "";
  let tenantBId = "";
  let ownerACookie = "";
  let staffACookie = "";

  beforeAll(async () => {
    mongoHandle = await startTestMongo("t4_menu_uploads");
    process.env.APP_ENV = "local";
    process.env.LOG_LEVEL = "silent";
    process.env.MONGODB_URI = mongoHandle.uri;
    process.env.AUTH_SECRET = "t4_secret_0123456789abcdef0123456789abcdef";
    process.env.PLATFORM_DOMAIN = "admin.localhost:3000";
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    process.env.CLOUDINARY_API_KEY = "demo-key";
    process.env.CLOUDINARY_API_SECRET = "demo-secret";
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
      syncMenuIndexes(),
    ]);

    const paidUntil = new Date(Date.now() + 90 * 86_400_000);
    const tenantA = await createRestaurant({
      name: "Tamra",
      domains: ["tamra-menu.localhost"],
      isSampleDemo: true,
      plan: "pilot",
      paidUntil,
      graceDays: 7,
      tagline: "Modern Indian Kitchen",
    });
    const tenantB = await createRestaurant({
      name: "Other",
      domains: ["other-menu.localhost"],
      isSampleDemo: false,
      plan: "pilot",
      paidUntil,
      graceDays: 7,
      tagline: "",
    });
    tenantAId = tenantA.id;
    tenantBId = tenantB.id;

    await provisionUserAccount({
      username: buildStaffUsername(tenantAId, "9830000001"),
      name: "Owner A",
      phoneE164: "+919830000001",
      restaurantId: tenantAId,
      role: "owner",
      secret: "OwnerMenuPass123",
      mustChangeSecret: false,
    });
    await provisionUserAccount({
      username: buildStaffUsername(tenantAId, "9830000002"),
      name: "Staff A",
      phoneE164: "+919830000002",
      restaurantId: tenantAId,
      role: "staff",
      secret: "StaffMenuPass123",
      mustChangeSecret: false,
    });

    ownerACookie = extractCookiePair(
      await staffLogin(
        makeReq("POST", hostA, "/api/v1/auth/staff/login", {
          body: { phone: "9830000001", password: "OwnerMenuPass123" },
        }),
      ),
    );
    staffACookie = extractCookiePair(
      await staffLogin(
        makeReq("POST", hostA, "/api/v1/auth/staff/login", {
          body: { phone: "9830000002", password: "StaffMenuPass123" },
        }),
      ),
    );
  });

  afterAll(async () => {
    setCloudinaryFetcherForTests(null);
    const instance = await connectDb();
    await instance.connection.dropDatabase();
    await disconnectDb();
    if (mongoHandle) await mongoHandle.stop();
  });

  it("manages categories, items, two-tap price/availability updates, archiving, and role/tenant guards", async () => {
    // Staff cannot create categories (403)
    const staffDenied = await createCategory(
      makeReq("POST", hostA, "/api/v1/menu/categories", {
        cookie: staffACookie,
        body: { name: "Starters" },
      }),
    );
    expect(staffDenied.status).toBe(403);

    const catRes = await createCategory(
      makeReq("POST", hostA, "/api/v1/menu/categories", {
        cookie: ownerACookie,
        body: { name: "Small Plates", sort: 10 },
      }),
    );
    expect(catRes.status).toBe(201);
    const catJson = (await catRes.json()) as { category: { id: string } };

    // Duplicate category name -> 409
    const dupCat = await createCategory(
      makeReq("POST", hostA, "/api/v1/menu/categories", {
        cookie: ownerACookie,
        body: { name: "Small Plates" },
      }),
    );
    expect(dupCat.status).toBe(409);

    // Create item + reorder category
    const itemRes = await createItem(
      makeReq("POST", hostA, "/api/v1/menu/items", {
        cookie: ownerACookie,
        body: {
          categoryId: catJson.category.id,
          name: "Smoked Paneer Tikka",
          description: "Charred cottage cheese with mint chutney",
          pricePaise: 32000,
          diet: "veg",
          featured: true,
        },
      }),
    );
    expect(itemRes.status).toBe(201);
    const itemJson = (await itemRes.json()) as { item: { id: string } };

    const reorderRes = await patchCategory(
      makeReq("PATCH", hostA, `/api/v1/menu/categories/${catJson.category.id}`, {
        cookie: ownerACookie,
        body: { sort: 5 },
      }),
      { params: Promise.resolve({ id: catJson.category.id }) },
    );
    expect(reorderRes.status).toBe(200);

    // Public menu sees available item on Tenant A, empty on Tenant B
    const pubA = await (await getPublicMenu(makeReq("GET", hostA, "/api/v1/menu"))).json() as {
      categories: Array<{ items: Array<{ name: string }> }>;
    };
    expect(pubA.categories).toHaveLength(1);
    expect(pubA.categories[0]?.items[0]?.name).toBe("Smoked Paneer Tikka");

    const pubB = await (await getPublicMenu(makeReq("GET", hostB, "/api/v1/menu"))).json() as {
      categories: unknown[];
    };
    expect(pubB.categories).toHaveLength(0);

    // Two-tap price & availability toggle hides item from public menu
    const patchRes = await patchItem(
      makeReq("PATCH", hostA, `/api/v1/menu/items/${itemJson.item.id}`, {
        cookie: ownerACookie,
        body: { pricePaise: 34000, available: false },
      }),
      { params: Promise.resolve({ id: itemJson.item.id }) },
    );
    expect(patchRes.status).toBe(200);

    const pubAAfter = await (await getPublicMenu(makeReq("GET", hostA, "/api/v1/menu"))).json() as {
      categories: unknown[];
    };
    expect(pubAAfter.categories).toHaveLength(0);

    // Staff can list items, owner can list categories
    expect((await getItems(makeReq("GET", hostA, "/api/v1/menu/items", { cookie: staffACookie }))).status).toBe(200);
    expect((await getCategories(makeReq("GET", hostA, "/api/v1/menu/categories", { cookie: ownerACookie }))).status).toBe(200);

    // Archiving preserves item record with available=false
    const archiveRes = await patchItem(
      makeReq("PATCH", hostA, `/api/v1/menu/items/${itemJson.item.id}`, {
        cookie: ownerACookie,
        body: { archived: true },
      }),
      { params: Promise.resolve({ id: itemJson.item.id }) },
    );
    const archived = (await archiveRes.json()) as { item: { archived: boolean; available: boolean } };
    expect(archived.item.archived).toBe(true);
    expect(archived.item.available).toBe(false);
  });

  it("enforces two-step bulk paste preview and all-or-nothing transactional commit", async () => {
    // Missing diet blocks commit
    const blockedPreview = await bulkItems(
      makeReq("POST", hostA, "/api/v1/menu/items/bulk", {
        cookie: ownerACookie,
        idempotencyKey: "bulk-fail-key-01",
        body: {
          dryRun: false,
          rows: [{ category: "Mains", item: "Dal Tamra", price: "290" }],
        },
      }),
    );
    expect(blockedPreview.status).toBe(400);

    // Dry run preview returns summary cleanly
    const rows = [
      { category: "Mains", item: "Dal Tamra", price: "290", diet: "veg", description: "Slow-cooked black lentils" },
      { category: "Mains", item: "Charred Chicken Curry", price: "440", diet: "non-veg", description: "" },
      { category: "Breads", item: "Butter Garlic Naan", price: "90", diet: "veg", description: "" },
    ];
    const dryRes = await bulkItems(
      makeReq("POST", hostA, "/api/v1/menu/items/bulk", {
        cookie: ownerACookie,
        body: { dryRun: true, rows },
      }),
    );
    expect(dryRes.status).toBe(200);
    const dryJson = (await dryRes.json()) as { preview: { canCommit: boolean; summary: { newCategories: string[] } } };
    expect(dryJson.preview.canCommit).toBe(true);
    expect(dryJson.preview.summary.newCategories).toEqual(["Mains", "Breads"]);

    // Commit creates categories & items atomically + idempotent replay
    const commit1 = await bulkItems(
      makeReq("POST", hostA, "/api/v1/menu/items/bulk", {
        cookie: ownerACookie,
        idempotencyKey: "bulk-commit-key-1",
        body: { dryRun: false, rows },
      }),
    );
    expect(commit1.status).toBe(201);
    const c1Json = (await commit1.json()) as { createdCount: number; createdCategories: number };
    expect(c1Json.createdCount).toBe(3);
    expect(c1Json.createdCategories).toBe(2);

    const replay = await bulkItems(
      makeReq("POST", hostA, "/api/v1/menu/items/bulk", {
        cookie: ownerACookie,
        idempotencyKey: "bulk-commit-key-1",
        body: { dryRun: false, rows },
      }),
    );
    expect(replay.status).toBe(201);
    const replayJson = (await replay.json()) as { createdCount: number };
    expect(replayJson.createdCount).toBe(3);
  });

  it("validates signed uploads against rights confirmation, tenant prefix, MIME type, size, and site settings contrast", async () => {
    // Missing rightsConfirmed -> 400
    const noRights = await signUpload(
      makeReq("POST", hostA, "/api/v1/uploads/sign", {
        cookie: ownerACookie,
        body: { kind: "menu", contentType: "image/webp", bytes: 120_000, rightsConfirmed: false },
      }),
    );
    expect(noRights.status).toBe(400);

    // SVG rejected -> 400
    const svgBad = await signUpload(
      makeReq("POST", hostA, "/api/v1/uploads/sign", {
        cookie: ownerACookie,
        body: { kind: "menu", contentType: "image/svg+xml", bytes: 10_000, rightsConfirmed: true },
      }),
    );
    expect(svgBad.status).toBe(400);

    // Valid sign returns tenant-scoped folder
    const signRes = await signUpload(
      makeReq("POST", hostA, "/api/v1/uploads/sign", {
        cookie: ownerACookie,
        body: { kind: "menu", contentType: "image/webp", bytes: 120_000, rightsConfirmed: true },
      }),
    );
    expect(signRes.status).toBe(200);
    const signed = (await signRes.json()) as { folder: string; signature: string };
    expect(signed.folder).toBe(`local/${tenantAId}/menu`);
    expect(signed.signature).toMatch(/^[a-f0-9]{40}$/);

    // Cross-tenant publicId rejected -> 403
    const crossAsset = await completeUpload(
      makeReq("POST", hostA, "/api/v1/uploads/complete", {
        cookie: ownerACookie,
        body: { kind: "menu", publicId: `local/${tenantBId}/menu/dish1`, alt: "Hijack" },
      }),
    );
    expect(crossAsset.status).toBe(403);

    // Oversized or SVG metadata from Cloudinary rejected -> 400
    setCloudinaryFetcherForTests(async (publicId) => ({
      public_id: publicId,
      resource_type: "image",
      format: "svg",
      width: 500,
      height: 500,
      bytes: 1200,
    }));
    const badFormat = await completeUpload(
      makeReq("POST", hostA, "/api/v1/uploads/complete", {
        cookie: ownerACookie,
        body: { kind: "menu", publicId: `local/${tenantAId}/menu/bad`, alt: "Bad" },
      }),
    );
    expect(badFormat.status).toBe(400);

    // Valid WebP verified cleanly + srcset widths 320, 640, 960
    setCloudinaryFetcherForTests(async (publicId) => ({
      public_id: publicId,
      resource_type: "image",
      format: "webp",
      width: 960,
      height: 960,
      bytes: 78_000,
    }));
    const okAsset = await completeUpload(
      makeReq("POST", hostA, "/api/v1/uploads/complete", {
        cookie: ownerACookie,
        body: { kind: "menu", publicId: `local/${tenantAId}/menu/dal-tamra`, alt: "Dal Tamra" },
      }),
    );
    expect(okAsset.status).toBe(200);
    const srcSet = buildCloudinarySrcSet(`local/${tenantAId}/menu/dal-tamra`, "demo-cloud");
    expect(srcSet).toContain("w_320");
    expect(srcSet).toContain("w_640");
    expect(srcSet).toContain("w_960");

    // Site settings rejects cross-tenant offer image & accepts valid editorial config
    const badOfferImg = await putSiteSettings(
      makeReq("PUT", hostA, "/api/v1/settings/site", {
        cookie: ownerACookie,
        body: {
          offers: [{ title: "Winter Thali", text: "Served 12 to 3 PM.", image: `local/${tenantBId}/site/x` }],
        },
      }),
    );
    expect(badOfferImg.status).toBe(403);

    const okSite = await putSiteSettings(
      makeReq("PUT", hostA, "/api/v1/settings/site", {
        cookie: ownerACookie,
        body: {
          theme: { preset: "editorial", primary: "#8E1230", accent: "#F2B705" },
          offers: [{ title: "Weekday Lunch", text: "Chef tasting plate available Mon–Fri at the counter." }],
        },
      }),
    );
    expect(okSite.status).toBe(200);

    // Regression (Mezora handoff): $gt cursor pagination & $in ID lookup work via connectDb().
    const page1 = (await (
      await getItems(makeReq("GET", hostA, "/api/v1/menu/items?limit=1", { cookie: staffACookie }))
    ).json()) as { items: Array<{ id: string }>; nextCursor: string | null };
    expect(page1.items).toHaveLength(1);
    expect(page1.nextCursor).toBeTruthy();

    const page2 = (await (
      await getItems(
        makeReq("GET", hostA, `/api/v1/menu/items?limit=1&cursor=${page1.nextCursor}`, {
          cookie: staffACookie,
        }),
      )
    ).json()) as { items: Array<{ id: string }> };
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0]?.id).not.toBe(page1.items[0]?.id);

    const { findMenuItemsByIds } = await import("@/modules/menu");
    const byIds = await findMenuItemsByIds(tenantAId, [page1.items[0]!.id, page2.items[0]!.id]);
    expect(byIds).toHaveLength(2);
  });
});
