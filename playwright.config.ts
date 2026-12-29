import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://demo.localhost:3000",
    headless: true,
    ignoreHTTPSErrors: true,
  },
  reporter: [["list"]],
});
