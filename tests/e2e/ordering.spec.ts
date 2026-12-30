import { expect, test } from "@playwright/test";

const BASE = process.env.E2E_BASE_URL ?? "http://demo.localhost:3000";

test.describe("Stage 2 QR Table Ordering E2E", () => {
  test("owner creates table QR -> diner scans, orders & cancels New -> re-orders -> staff sees warning & accepts -> pays bill & closes session", async ({
    browser,
  }) => {
    const uniqueTable = `E2E-${String(Date.now()).slice(-4)}`;

    // 1. Owner logs in & creates table with scannable SVG QR
    const ownerCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ownerPage = await ownerCtx.newPage();
    await ownerPage.goto(`${BASE}/owner/login`, { waitUntil: "load" });
    await ownerPage.getByLabel(/Mobile number/i).fill("9876500001");
    await ownerPage.getByLabel(/Password/i).fill("LocalDemoOwnerPass1!");
    await ownerPage.getByRole("button", { name: "Sign in" }).click();
    await ownerPage.waitForURL(/\/owner$/);

    await ownerPage.goto(`${BASE}/owner/tables`, { waitUntil: "load" });
    await ownerPage.getByPlaceholder(/New table label/i).fill(uniqueTable);
    await ownerPage.getByRole("button", { name: /Create table & QR/i }).click();
    await expect(ownerPage.getByText(/Printable QR Tent Card/i)).toBeVisible();
    await expect(ownerPage.locator(`svg[aria-label="QR code for ${uniqueTable}"]`)).toBeVisible();

    const qrHref = await ownerPage.getByRole("link", { name: /Open test QR scan/i }).getAttribute("href");
    expect(qrHref).toMatch(/^\/t\//);
    await ownerCtx.close();

    // 2. Guest scans QR URL on phone viewport -> redirected to /menu?table=... with active session
    const guestCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const guestPage = await guestCtx.newPage();
    await guestPage.goto(`${BASE}${qrHref}`, { waitUntil: "load" });
    await guestPage.waitForURL(/\/menu\?table=/);
    await expect(guestPage.getByText(`Table ${uniqueTable}`, { exact: true })).toBeVisible();

    // Add Smoked Paneer Tikka and submit first order, then cancel while New
    const paneerRow = guestPage.locator("li", { hasText: "Smoked Paneer Tikka" });
    await paneerRow.getByRole("button", { name: "+ Add" }).click();
    await guestPage.getByRole("button", { name: /Review order/i }).click();
    await guestPage.getByRole("button", { name: /Place order/i }).click();
    await expect(guestPage.getByText(/New · Waiting for counter/i)).toBeVisible();

    await guestPage.getByRole("button", { name: "Cancel order" }).click();
    await expect(guestPage.getByText("Cancelled", { exact: true })).toBeVisible();

    // Place second order for staff to accept
    await paneerRow.getByRole("button", { name: "+ Add" }).click();
    await guestPage.getByRole("button", { name: /Review order/i }).click();
    await guestPage.getByRole("button", { name: /Place order/i }).click();
    await expect(guestPage.getByText(/New · Waiting for counter/i)).toBeVisible();

    // 3. Staff logs in -> checks /staff/orders -> sees table & warning -> accepts & adds to bill
    const staffCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const staffPage = await staffCtx.newPage();
    await staffPage.goto(`${BASE}/staff/login`, { waitUntil: "load" });
    await staffPage.getByLabel(/Mobile number/i).fill("9876500002");
    await staffPage.getByLabel(/Password/i).fill("LocalDemoStaffPass1!");
    await staffPage.getByRole("button", { name: "Sign in" }).click();
    await staffPage.waitForURL(/\/staff$/);

    await staffPage.goto(`${BASE}/staff/orders`, { waitUntil: "load" });
    const orderCard = staffPage.locator("article", { hasText: uniqueTable }).first();
    await expect(orderCard).toBeVisible();
    await expect(orderCard.getByText(/New table — confirm guest at table/i)).toBeVisible();
    await orderCard.getByRole("button", { name: /Accept & add to bill/i }).click();
    await expect(staffPage.getByText(/Accepted .* added items to Bill #/i)).toBeVisible();

    // Mark bill paid directly from /staff/bills (closes table session!)
    await staffPage.goto(`${BASE}/staff/bills`, { waitUntil: "load" });
    await staffPage.getByRole("button", { name: /^Mark paid$/i }).first().click();
    await expect(staffPage.getByText(/marked paid/i)).toBeVisible();
    await staffCtx.close();

    // 4. Guest reloads /menu -> session closed, no cart steppers shown
    await guestPage.reload({ waitUntil: "load" });
    await expect(guestPage.getByText("View-only menu. Please order at the table or counter.")).toBeVisible();
    await guestCtx.close();
  });
});
