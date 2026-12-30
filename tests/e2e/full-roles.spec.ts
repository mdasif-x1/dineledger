import { expect, test } from "@playwright/test";

const BASE = process.env.E2E_BASE_URL ?? "http://demo.localhost:3000";
const OWNER_PHONE = "9876500001";
const OWNER_PASS = process.env.DEMO_OWNER_PASSWORD ?? "LocalDemoOwnerPass1!";
const STAFF_PHONE = "9876500002";
const STAFF_PASS = process.env.DEMO_STAFF_PASSWORD ?? "LocalDemoStaffPass1!";

test.describe("Full-role E2E walkthrough", () => {
  test("public /terms displays live active campaign rules and blocks /admin on tenant host", async ({ page }) => {
    await page.goto(`${BASE}/terms`, { waitUntil: "load" });
    await expect(page.getByText(/6 qualifying visits/i)).toBeVisible();
    await expect(page.getByText(/60 days/i)).toBeVisible();

    const adminResp = await page.goto(`${BASE}/admin/login`, { waitUntil: "load" });
    expect(adminResp?.status()).toBe(404);
  });

  test("staff billing -> customer temp PIN change -> rewards -> owner overview, bulk preview & void", async ({ page }) => {
    const uniquePhone = `94${String(Date.now()).slice(-8)}`;
    const uniqueDish = `E2E Kebab ${Date.now()}`;

    // 1. Staff login & 3-item bill + mark paid with customer phone
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/staff/login`, { waitUntil: "load" });
    await page.getByLabel("Mobile number").fill(STAFF_PHONE);
    await page.getByLabel("Password").fill(STAFF_PASS);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/staff");
    await expect(page.getByRole("heading", { name: "New bill" })).toBeVisible();

    // Switch to Small Plates category and tap first 2 menu tiles
    await page.getByRole("button", { name: "Small Plates" }).click();
    await page.getByRole("button", { name: /Smoked Paneer Tikka/i }).click();
    await page.getByRole("button", { name: /Crispy Lotus Stem/i }).click();
    await page.getByRole("button", { name: /2 items/i }).click();
    await expect(page.getByText(/Draft saved/i)).toBeVisible();
    await page.screenshot({ path: ".screenshots/staff-billing-390x844.png", fullPage: false });

    await page.getByPlaceholder("10-digit phone").fill(uniquePhone);
    await page.getByPlaceholder("Guest name").fill("Meera E2E");
    await page.getByRole("button", { name: "Mark paid" }).click();
    await expect(page.getByText(/marked paid/i)).toBeVisible();
    const pinBlock = page.getByText(/One-time temporary PIN/i);
    await expect(pinBlock).toBeVisible();
    const pinText = (await pinBlock.textContent()) ?? "";
    const pinMatch = pinText.match(/(\d{6})\s*$/);
    expect(pinMatch?.[1]).toMatch(/^\d{6}$/);
    const tempPin = pinMatch![1]!;

    // Staff open bills, lookup, today
    await page.goto(`${BASE}/staff/bills`, { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "Bills" })).toBeVisible();
    await page.goto(`${BASE}/staff/today`, { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: /Today/i })).toBeVisible();
    await page.goto(`${BASE}/staff/lookup`, { waitUntil: "load" });
    await page.getByPlaceholder("10-digit mobile number").fill(uniquePhone);
    await page.getByRole("button", { name: "Lookup" }).click();
    await expect(page.getByText("Meera E2E")).toBeVisible();

    // Sign out staff
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL("**/staff/login");

    // 2. Customer login with temporary PIN -> forced change PIN -> view rewards
    await page.goto(`${BASE}/rewards/login`, { waitUntil: "load" });
    await page.getByLabel("Mobile number").fill(uniquePhone);
    await page.getByLabel("6-digit PIN").fill(tempPin);
    await page.getByRole("button", { name: /Sign in to rewards/i }).click();
    await page.waitForURL("**/rewards/change-pin");

    await page.getByLabel(/Current \/ temporary PIN/i).fill(tempPin);
    await page.getByLabel(/Choose a new 6-digit PIN/i).fill("759314");
    await page.getByLabel(/Confirm new 6-digit PIN/i).fill("759314");
    await page.getByRole("button", { name: "Save new PIN" }).click();
    await page.waitForURL("**/rewards/login");

    await page.getByLabel("Mobile number").fill(uniquePhone);
    await page.getByLabel("6-digit PIN").fill("759314");
    await page.getByRole("button", { name: /Sign in to rewards/i }).click();
    await page.waitForURL("**/rewards");
    await expect(page.getByText("Meera E2E")).toBeVisible();
    await expect(page.getByText(/1 of 6 visits/i)).toBeVisible();
    await page.screenshot({ path: ".screenshots/customer-rewards-390x844.png", fullPage: true });
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL("**/rewards/login");

    // 3. Owner login -> desktop overview, bulk paste preview, customers, bills, rewards, site, audit, exports
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(`${BASE}/owner/login`, { waitUntil: "load" });
    await page.getByLabel("Mobile number").fill(OWNER_PHONE);
    await page.getByLabel("Password").fill(OWNER_PASS);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/owner");
    await expect(page.getByText(/Figures are sales, not profit/i)).toBeVisible();
    await expect(page.getByText(/Phone capture rate/i)).toBeVisible();
    await page.screenshot({ path: ".screenshots/owner-overview-1600x900.png", fullPage: true });

    // Owner menu -> Featured toggle & Bulk paste preview with missing diet picker
    await page.goto(`${BASE}/owner/menu`, { waitUntil: "load" });
    const firstFeaturedBtn = page.getByRole("button", { name: /^(Featured|Standard)$/ }).first();
    const beforeFeatured = await firstFeaturedBtn.textContent();
    await firstFeaturedBtn.click();
    await expect(firstFeaturedBtn).toHaveText(beforeFeatured === "Featured" ? "Standard" : "Featured");
    // Restore original featured state
    await firstFeaturedBtn.click();
    await expect(firstFeaturedBtn).toHaveText(beforeFeatured!);

    await page.getByRole("button", { name: "Bulk paste" }).click();
    await page.getByPlaceholder(/Paneer Tikka/i).fill(`Small Plates, ${uniqueDish}, 295`);
    await page.getByRole("button", { name: "Preview rows" }).click();
    await expect(page.getByText(/Needs diet: 1/i)).toBeVisible();
    await page.screenshot({ path: ".screenshots/owner-bulk-preview-1600x900.png", fullPage: false });
    await expect(page.getByRole("button", { name: /Save all/i })).toBeDisabled();

    // Check /owner/site live WCAG contrast badge
    await page.goto(`${BASE}/owner/site`, { waitUntil: "load" });
    await expect(page.getByText(/WCAG 2\.2 AA Contrast: Pass/i)).toBeVisible();
    const primaryColorInput = page.getByLabel(/Primary colour/i);
    const savedPrimary = await primaryColorInput.inputValue();
    await primaryColorInput.fill("#FFFFFF");
    await expect(page.getByText(/Contrast Check Failed/i)).toBeVisible();
    await primaryColorInput.fill(savedPrimary);
    await expect(page.getByText(/WCAG 2\.2 AA Contrast: Pass/i)).toBeVisible();

    // Check remaining owner sub-pages load cleanly
    for (const path of [
      "/owner/customers",
      "/owner/bills",
      "/owner/rewards",
      "/owner/staff",
      "/owner/audit",
      "/owner/exports",
    ]) {
      await page.goto(`${BASE}${path}`, { waitUntil: "load" });
      await expect(page.locator("h1")).toBeVisible();
    }

    // Verify security headers on public page response (use 127.0.0.1 + Host header on Windows)
    const parsedBase = new URL(BASE);
    const homeRes = await page.request.get(`http://127.0.0.1:${parsedBase.port || "3000"}/`, {
      headers: { host: parsedBase.host },
    });
    expect(homeRes.headers()["x-content-type-options"]).toBe("nosniff");
    expect(homeRes.headers()["referrer-policy"]).toBeTruthy();
    expect(homeRes.headers()["content-security-policy"]).toContain("default-src 'self'");
  });
});
