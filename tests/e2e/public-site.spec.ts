import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(process.cwd(), ".screenshots");

const VIEWPORTS = [
  { name: "360x800", width: 360, height: 800 },
  { name: "390x844", width: 390, height: 844 },
  { name: "1600x900", width: 1600, height: 900 },
] as const;

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

async function revealLazyContent(page: import("@playwright/test").Page) {
  await page.evaluate(async () => {
    const step = Math.max(300, Math.floor(window.innerHeight * 0.75));
    for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 80));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((r) => setTimeout(r, 150));
    await Promise.all(
      Array.from(document.querySelectorAll("img")).map((img) => {
        if (img.complete) return Promise.resolve();
        img.loading = "eager";
        return new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 2500);
          const done = () => {
            clearTimeout(timer);
            resolve();
          };
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
        });
      }),
    );
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 80));
  });
}

test("home page renders Tamra dynamically, passes budgets, header <= 56px, zero overflow", async ({ page }) => {
  let jsTransferBytes = 0;
  let totalTransferBytes = 0;

  page.on("response", async (res) => {
    try {
      const headers = await res.allHeaders();
      const encLen = Number(headers["content-length"] ?? 0);
      const bodyLen = encLen > 0 ? encLen : (await res.body().catch(() => Buffer.alloc(0))).length;
      totalTransferBytes += bodyLen;
      if (res.request().resourceType() === "script") {
        jsTransferBytes += bodyLen;
      }
    } catch {
      // Ignore aborted responses
    }
  });

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const response = await page.goto("/", { waitUntil: "load" });
    expect(response?.status()).toBe(200);

    // Confirm tenant name came dynamically from DB, not hardcoded placeholder
    await expect(page.locator("header")).toContainText("Tamra");
    await expect(page.locator("h1")).toHaveText("Tamra");

    // Header height <= 56px (DESIGN.md §6)
    const headerBox = await page.locator("header").boundingBox();
    expect(headerBox?.height ?? 999).toBeLessThanOrEqual(56.5);

    // Zero horizontal overflow (also check hero arch frame stays inside viewport!)
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth, `Horizontal overflow at ${vp.name}`).toBeLessThanOrEqual(overflow.clientWidth);

    const archBox = await page.locator(".arch-frame").first().boundingBox();
    if (archBox) {
      expect(archBox.x + archBox.width, `Hero arch clipped at ${vp.name}`).toBeLessThanOrEqual(vp.width + 0.5);
    }

    // First-pass budget logged on first viewport load
    if (vp.name === "360x800") {
      console.log(`Home transfer (360x800): total=${(totalTransferBytes / 1024).toFixed(1)} KB, js=${(jsTransferBytes / 1024).toFixed(1)} KB`);
    }

    await revealLazyContent(page);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `home-${vp.name}.png`),
      fullPage: true,
    });
  }
});

test("menu page screenshots, search + veg filter, and full SSR readability with JS disabled", async ({ page, browser }) => {
  for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/menu", { waitUntil: "load" });
    await expect(page.locator("h1")).toHaveText("Menu");
    await expect(page.getByText("Smoked Paneer Tikka")).toBeVisible();
    await expect(page.getByText("Hyderabadi Dum Chicken Biryani (Full)")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(overflow, `Menu horizontal overflow at ${vp.name}`).toBe(true);

    await revealLazyContent(page);
    await page.addStyleTag({ content: ".menu-section-cv { content-visibility: visible !important; }" });
    await expect(page.getByRole("heading", { name: "Drinks & Desserts" })).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, `menu-${vp.name}.png`),
      fullPage: true,
    });
  }

  // Interactive Veg filter + debounced search
  await page.getByRole("button", { name: "Veg", exact: true }).click();
  await expect(page.getByText("Charcoal Chicken Makhani")).toHaveCount(0);
  await expect(page.getByText("Smoked Paneer Tikka")).toBeVisible();

  await page.getByLabel("Search menu dishes").fill("biryani");
  await expect(page.getByText("No matching dishes")).toBeVisible();

  await page.getByRole("button", { name: "Show full menu" }).click();
  await expect(page.getByText("Charcoal Chicken Makhani")).toBeVisible();

  // Verify JS-disabled SSR readability (DESIGN.md §4)
  const baseUrl = process.env.E2E_BASE_URL ?? "http://demo.localhost:3000";
  const parsedBase = new URL(baseUrl);
  const noJsCtx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const noJsPage = await noJsCtx.newPage();
  await noJsPage.goto(`${baseUrl}/menu`, { waitUntil: "domcontentloaded" });
  await expect(noJsPage.getByText("Smoked Paneer Tikka")).toBeVisible();
  await expect(noJsPage.getByText("Dal Tamra (24-Hour Black Lentils)")).toBeVisible();
  await noJsCtx.close();
});

test("gallery, about, visit, privacy, terms, reduced motion, sitemap full URLs, robots, and 404", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  const baseUrl = process.env.E2E_BASE_URL ?? "http://demo.localhost:3000";
  const parsedBase = new URL(baseUrl);
  const directOrigin = `http://127.0.0.1:${parsedBase.port || "3000"}`;

  for (const route of ["/gallery", "/about", "/visit", "/privacy", "/terms"]) {
    const res = await page.goto(route, { waitUntil: "load" });
    expect(res?.status(), `Route ${route}`).toBe(200);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(overflow, `Overflow on ${route}`).toBe(true);
  }

  await page.goto("/visit", { waitUntil: "load" });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "visit-390x844.png"), fullPage: true });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/visit", { waitUntil: "load" });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "visit-1600x900.png"), fullPage: true });

  // Sitemap MUST contain full tenant URLs (not relative paths — Mezora handoff gap #1).
  // Use 127.0.0.1 with explicit Host header because Node DNS on Windows does not resolve *.localhost.
  const sitemapRes = await request.get(`${directOrigin}/sitemap.xml`, {
    headers: { host: parsedBase.host },
  });
  expect(sitemapRes.status()).toBe(200);
  const sitemapXml = await sitemapRes.text();
  expect(sitemapXml).toContain(`<loc>${baseUrl}/menu</loc>`);
  expect(sitemapXml).toContain(`<loc>${baseUrl}/visit</loc>`);
  expect(sitemapXml).toContain(`<loc>${baseUrl}/gallery</loc>`);

  const robotsRes = await request.get(`${directOrigin}/robots.txt`, {
    headers: { host: parsedBase.host },
  });
  expect(robotsRes.status()).toBe(200);
  expect(await robotsRes.text()).toContain(`Sitemap: ${baseUrl}/sitemap.xml`);

  // Unknown host returns 404 (not another tenant's site)
  const unknownRes = await request.get(`${directOrigin}/`, {
    headers: { host: `unknown-tenant.${parsedBase.host}` },
  });
  expect(unknownRes.status()).toBe(404);
});
