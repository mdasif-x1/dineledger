import { createRestaurant, getRestaurantByDomain, updateSiteSettings } from "@/modules/restaurant";
import { disconnectDb } from "@/platform/db";
import { logger } from "@/platform/logger";

// CLI to create a restaurant tenant locally (TRD §4 & TASKS T2).
// Defaults to the clearly labeled sample demo tenant "Tamra" on demo.localhost.
async function main() {
  const name = process.argv[2] ?? "Tamra";
  const domain = (process.argv[3] ?? "demo.localhost").toLowerCase();
  const isSampleDemo = process.argv[4] !== "--real";

  const existing = await getRestaurantByDomain(domain);
  if (existing) {
    logger.info({ restaurantId: existing.id, domain, name: existing.name }, "restaurant already exists");
    return;
  }

  const paidUntil = new Date();
  paidUntil.setUTCDate(paidUntil.getUTCDate() + 90);

  const created = await createRestaurant({
    name,
    tagline: isSampleDemo ? "Modern Indian Kitchen" : "",
    isSampleDemo,
    domains: [domain],
    plan: "pilot",
    paidUntil,
    graceDays: 7,
  });

  if (isSampleDemo) {
    await updateSiteSettings(created.id, {
      theme: { preset: "editorial", primary: "#8E1230", accent: "#F2B705" },
      content: {
        storyTitle: "Slow fire, honest spice",
        story:
          "Sample demo profile for Tamra — Modern Indian Kitchen. Replace this text, address, contact numbers, and photos when onboarding a real restaurant.",
        address: "Sample Address — Update in Owner Settings",
        phone: "",
        whatsapp: "",
        mapUrl: "",
      },
      hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
        day,
        open: "11:30",
        close: "23:00",
        closed: false,
      })),
    });
  }

  logger.info(
    { restaurantId: created.id, name: created.name, domain, isSampleDemo },
    "restaurant created",
  );
}

main()
  .catch((err: unknown) => {
    logger.error({ err: err instanceof Error ? err.message : "unknown" }, "create-restaurant failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDb();
  });
