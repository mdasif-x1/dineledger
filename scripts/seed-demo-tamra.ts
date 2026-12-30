import crypto from "node:crypto";
import mongoose from "mongoose";
import { getBusinessDate } from "@/lib/time";
import { syncBillingIndexes } from "@/modules/billing";
import { getBillModel, getCounterModel } from "@/modules/billing/model";
import { syncCustomerIndexes } from "@/modules/customers";
import { getCustomerModel } from "@/modules/customers/model";
import { findActiveCampaign, syncLoyaltyIndexes, updateCampaignRules } from "@/modules/loyalty";
import { getMenuCategoryModel, getMenuItemModel } from "@/modules/menu/model";
import { syncOrderingIndexes } from "@/modules/ordering";
import { getTableModel } from "@/modules/ordering/model";
import { createRestaurant, getRestaurantByDomain, syncRestaurantIndexes } from "@/modules/restaurant";
import { getRestaurantModel } from "@/modules/restaurant/model";
import { ensureAuthCollections, buildStaffUsername } from "@/platform/auth";
import { getAuthStateModel, syncAuthStateIndexes } from "@/platform/authState";
import { disconnectDb, connectDb } from "@/platform/db";
import { logger } from "@/platform/logger";
import { provisionUserAccount } from "@/platform/session";

// Seeds the clearly-labeled sample demo restaurant "Tamra" on demo.localhost
// with realistic small-city boutique menu, bespoke local WebP photography,
// photo-less dishes (to verify clean fallback cards), and long dish names.
// Zero fabricated ratings, review counts, urgency, or fake struck-through prices.
async function main() {
  await connectDb();
  await ensureAuthCollections();
  await Promise.all([
    syncRestaurantIndexes(),
    syncAuthStateIndexes(),
    syncCustomerIndexes(),
    syncBillingIndexes(),
    syncLoyaltyIndexes(),
    syncOrderingIndexes(),
    getMenuCategoryModel().syncIndexes(),
    getMenuItemModel().syncIndexes(),
  ]);

  let tenant = await getRestaurantByDomain("demo.localhost");
  if (!tenant) {
    const paidUntil = new Date();
    paidUntil.setUTCDate(paidUntil.getUTCDate() + 180);
    tenant = await createRestaurant({
      name: "Tamra",
      tagline: "Modern Indian kitchen — copper-pot gravies, charcoal skewers, and quiet evenings.",
      isSampleDemo: true,
      domains: ["demo.localhost"],
      plan: "pilot",
      paidUntil,
      graceDays: 7,
    });
  }

  const rid = new mongoose.Types.ObjectId(tenant.id);

  await getRestaurantModel().updateOne(
    { _id: rid },
    {
      $set: {
        name: "Tamra",
        tagline: "Copper-pot gravies, charcoal skewers, and unhurried evenings.",
        isSampleDemo: true,
        theme: { preset: "editorial", primary: "#8E1230", accent: "#F2B705" },
        sections: { offers: true, categories: true, featured: true, story: true, gallery: true },
        content: {
          storyTitle: "Slow fire, honest spice",
          story:
            "Tamra cooks in small batches — whole spices roasted every morning, slow-simmered lentils finished in hammered copper, and breads pulled straight from the clay tandoor. This profile is a sample demonstration ready to be tailored to your restaurant.",
          address: "14 Civil Lines Road, Near Clock Tower (Sample Address)",
          mapUrl: "https://maps.google.com/?q=India",
          phone: "+91 98765 00000",
          whatsapp: "+919876500000",
        },
        hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
          day,
          open: "11:30",
          close: "23:00",
          closed: false,
        })),
        offers: [
          {
            title: "Weekday Lunch Plate",
            text: "Dal, one seasonal sabzi, two tandoori rotis, and jeera rice — Monday to Friday, 12:00 to 15:00.",
          },
          {
            title: "Evening Chai & Small Plates",
            text: "House masala chai poured alongside fresh paneer tikka from 17:00 to 19:00.",
          },
        ],
        reviewUrl: "https://g.page/r/sample-review-link",
        hero: {
          publicId: "demo:hero-spread",
          width: 960,
          height: 960,
          bytes: 95000,
          alt: "Tamra dining table spread with copper-pot curries, clay handi biryani, tandoori skewers, and garlic naan",
        },
        gallery: [
          {
            publicId: "demo:kitchen-story",
            width: 960,
            height: 720,
            bytes: 71000,
            alt: "Chef garnishing a dish beside hammered copper cookware",
          },
          {
            publicId: "demo:hero-spread",
            width: 960,
            height: 960,
            bytes: 95000,
            alt: "Evening dining spread with copper bowls, biryani handi, and tandoor breads",
          },
          {
            publicId: "demo:paneer-tikka",
            width: 960,
            height: 960,
            bytes: 74000,
            alt: "Charred smoked Paneer Tikka with mint-coriander chutney",
          },
          {
            publicId: "demo:butter-chicken",
            width: 960,
            height: 960,
            bytes: 61000,
            alt: "Charcoal-roasted Chicken Makhani in a copper bowl",
          },
          {
            publicId: "demo:tandoor-breads",
            width: 960,
            height: 960,
            bytes: 82000,
            alt: "Blistered Burnt Garlic Naan and Whole Wheat Tandoori Roti in brass basket",
          },
          {
            publicId: "demo:drinks-desserts",
            width: 960,
            height: 960,
            bytes: 77210,
            alt: "Kesar Badam Lassi in clay kulhad with cardamom chai and warm gulab jamun",
          },
        ],
      },
    },
  );

  // Reset & seed clean demo menu only if empty to stay idempotent.
  const MenuCategory = getMenuCategoryModel();
  const MenuItem = getMenuItemModel();
  const existingCats = await MenuCategory.countDocuments({ restaurantId: rid });

  if (existingCats === 0) {
    const catDefs = [
      { name: "Chaat & Street Bites", sort: 5 },
      { name: "Small Plates", sort: 10 },
      { name: "Copper-Pot Mains", sort: 20 },
      { name: "Rice & Biryani", sort: 30 },
      { name: "Tandoor Breads", sort: 40 },
      { name: "Mithai & Sweets", sort: 45 },
      { name: "Drinks & Desserts", sort: 50 },
    ];
    const createdCats = await MenuCategory.insertMany(
      catDefs.map((c) => ({ restaurantId: rid, name: c.name, sort: c.sort, archived: false })),
    );
    const catId = (name: string) => createdCats.find((c) => c.name === name)!._id;

    await MenuItem.insertMany([
      {
        restaurantId: rid,
        categoryId: catId("Chaat & Street Bites"),
        name: "Old Delhi Papdi Chaat",
        description: "Crisp flour wafers layered with spiced potatoes, chilled beaten dahi, tamarind glaze, and sev.",
        pricePaise: 18000,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 10,
      },
      {
        restaurantId: rid,
        categoryId: catId("Chaat & Street Bites"),
        name: "Lucknowi Dahi Bhalla",
        description: "Soft urad lentil dumplings soaked in saffron yoghurt, roasted cumin, and pomegranate pearls.",
        pricePaise: 19500,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 20,
      },
      {
        restaurantId: rid,
        categoryId: catId("Chaat & Street Bites"),
        name: "Punjabi Samosa Chaat",
        description: "Flaky spiced potato-pea samosa crushed with slow-simmered chole and mint chutney.",
        pricePaise: 17500,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 30,
      },
      {
        restaurantId: rid,
        categoryId: catId("Small Plates"),
        name: "Smoked Paneer Tikka",
        description: "House-set cottage cheese charred on skewers with mint chutney and pickled shallots.",
        pricePaise: 32000,
        diet: "veg",
        featured: true,
        available: true,
        archived: false,
        image: { publicId: "demo:paneer-tikka", width: 960, height: 960, bytes: 74000, alt: "Smoked Paneer Tikka" },
        sort: 10,
      },
      {
        restaurantId: rid,
        categoryId: catId("Small Plates"),
        name: "Crispy Lotus Stem Honey Chilli",
        description: "Thin-sliced kamal kakdi tossed with toasted sesame and mild red chillies.",
        pricePaise: 27000,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 20,
      },
      {
        restaurantId: rid,
        categoryId: catId("Small Plates"),
        name: "Masala Egg Keema Toast",
        description: "Spiced soft-scrambled egg on toasted local milk bread with coriander.",
        pricePaise: 21000,
        diet: "egg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 30,
      },
      {
        restaurantId: rid,
        categoryId: catId("Copper-Pot Mains"),
        name: "Charcoal Chicken Makhani",
        description: "Tandoor-roasted chicken simmered in velvety tomato butter gravy and dried fenugreek.",
        pricePaise: 44000,
        diet: "non-veg",
        featured: true,
        available: true,
        archived: false,
        image: { publicId: "demo:butter-chicken", width: 960, height: 960, bytes: 61000, alt: "Charcoal Chicken Makhani" },
        sort: 10,
      },
      {
        restaurantId: rid,
        categoryId: catId("Copper-Pot Mains"),
        name: "Dal Tamra (24-Hour Black Lentils)",
        description: "Slow-simmered urad dal finished with white butter and roasted cumin.",
        pricePaise: 29000,
        diet: "veg",
        featured: true,
        available: true,
        archived: false,
        image: null,
        sort: 20,
      },
      {
        restaurantId: rid,
        categoryId: catId("Rice & Biryani"),
        name: "Hyderabadi Dum Chicken Biryani (Full)",
        description: "Aged basmati steamed under dough with saffron, fried onions, and burhani raita.",
        pricePaise: 46000,
        diet: "non-veg",
        featured: true,
        available: true,
        archived: false,
        image: { publicId: "demo:dum-biryani", width: 960, height: 960, bytes: 119000, alt: "Hyderabadi Dum Biryani in clay pot" },
        sort: 10,
      },
      {
        restaurantId: rid,
        categoryId: catId("Rice & Biryani"),
        name: "Hyderabadi Dum Chicken Biryani (Half)",
        description: "Individual serving in a clay handi with cooling raita.",
        pricePaise: 28000,
        diet: "non-veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 20,
      },
      {
        restaurantId: rid,
        categoryId: catId("Tandoor Breads"),
        name: "Burnt Garlic Naan",
        description: "Clay-oven leavened flatbread brushed with butter and golden roasted garlic.",
        pricePaise: 8500,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: {
          publicId: "demo:tandoor-breads",
          width: 960,
          height: 960,
          bytes: 82000,
          alt: "Blistered Burnt Garlic Naan and Whole Wheat Tandoori Roti",
        },
        sort: 10,
      },
      {
        restaurantId: rid,
        categoryId: catId("Tandoor Breads"),
        name: "Whole Wheat Tandoori Roti",
        description: "Crisp blistered roti brushed with ghee.",
        pricePaise: 4500,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 20,
      },
      {
        restaurantId: rid,
        categoryId: catId("Tandoor Breads"),
        name: "Flaky Laccha Paratha",
        description: "Multi-layered whole wheat paratha crisped in the tandoor with cultured ghee.",
        pricePaise: 7500,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 30,
      },
      {
        restaurantId: rid,
        categoryId: catId("Mithai & Sweets"),
        name: "Kesar Rasmalai (2 Pieces)",
        description: "Hand-kneaded chhena discs poached in saffron-cardamom milk and topped with pistachios.",
        pricePaise: 18500,
        diet: "veg",
        featured: true,
        available: true,
        archived: false,
        image: null,
        sort: 10,
      },
      {
        restaurantId: rid,
        categoryId: catId("Mithai & Sweets"),
        name: "Warm Khoya Gulab Jamun",
        description: "Slow-fried milk-solid dumplings steeped in rose-scented cardamom syrup.",
        pricePaise: 15500,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 20,
      },
      {
        restaurantId: rid,
        categoryId: catId("Mithai & Sweets"),
        name: "Lucknowi Shahi Tukda",
        description: "Crisp ghee-toasted brioche layered with thick rabri, saffron, and toasted almonds.",
        pricePaise: 21000,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 30,
      },
      {
        restaurantId: rid,
        categoryId: catId("Drinks & Desserts"),
        name: "Kesar Badam Lassi",
        description: "Hand-churned yoghurt topped with saffron strands and crushed almonds.",
        pricePaise: 14000,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: {
          publicId: "demo:drinks-desserts",
          width: 960,
          height: 960,
          bytes: 77210,
          alt: "Kesar Badam Lassi with cardamom chai and gulab jamun",
        },
        sort: 10,
      },
      {
        restaurantId: rid,
        categoryId: catId("Drinks & Desserts"),
        name: "Roasted Cardamom Masala Chai",
        description: "Small-pot Assam tea steeped with freshly crushed green cardamom and ginger.",
        pricePaise: 6500,
        diet: "veg",
        featured: false,
        available: true,
        archived: false,
        image: null,
        sort: 20,
      },
    ]);
  }

  // Ensure default PRD 4.4 loyalty campaign exists for Tamra demo.
  const existingCampaign = await findActiveCampaign(tenant.id);
  if (!existingCampaign) {
    await updateCampaignRules({
      restaurantId: tenant.id,
      input: {
        active: true,
        visitsRequired: 6,
        cycleDays: 60,
        rateBps: 600,
        capPaise: 30_000,
        floorPaise: 0,
        rewardValidDays: 30,
        minBillPaise: 0,
        minRedeemMultiplier: 2,
      },
      actorId: "seed",
      actorRole: "owner",
      requestId: "seed-demo-campaign",
    });
  }

  // Seed sample demo bills & customers ONLY when bills collection for Tamra is empty (local/demo only).
  if (process.env.APP_ENV !== "production") {
    const existingBills = await getBillModel().countDocuments({ restaurantId: rid });
    if (existingBills === 0) {
      const activeMenuItems = await getMenuItemModel()
        .find({ restaurantId: rid, archived: false })
        .lean();
      if (activeMenuItems.length >= 3) {
        const custDocs = await getCustomerModel().insertMany([
          {
            restaurantId: rid,
            phone: "+919000090001",
            name: "Aarav Mehta (Sample)",
            authUserId: null,
            lastPaidAt: new Date(),
            lastStampedAt: new Date(),
            redeemCode: "K7M4P9",
            paidCount: 3,
            spendPaise: 242_000,
          },
          {
            restaurantId: rid,
            phone: "+919000090002",
            name: "Riya Sharma (Sample)",
            authUserId: null,
            lastPaidAt: new Date(Date.now() - 35 * 86_400_000),
            lastStampedAt: new Date(Date.now() - 35 * 86_400_000),
            redeemCode: "N3W8Q2",
            paidCount: 1,
            spendPaise: 76_000,
          },
        ]);

        const now = Date.now();
        const sampleBills = [
          { offsetDays: 0, hourOffset: 1, custIdx: 0, itemIdxs: [0, 3, 7] },
          { offsetDays: 1, hourOffset: 6, custIdx: 0, itemIdxs: [5, 8] },
          { offsetDays: 2, hourOffset: 3, custIdx: null, itemIdxs: [4, 7, 9] },
          { offsetDays: 4, hourOffset: 8, custIdx: 0, itemIdxs: [0, 5] },
          { offsetDays: 7, hourOffset: 5, custIdx: null, itemIdxs: [3, 6] },
          { offsetDays: 35, hourOffset: 7, custIdx: 1, itemIdxs: [0, 3] },
        ];

        const docsToInsert = sampleBills.map((sb, i) => {
          const dt = new Date(now - sb.offsetDays * 86_400_000 - sb.hourOffset * 3_600_000);
          const lines = sb.itemIdxs
            .map((idx) => activeMenuItems[idx % activeMenuItems.length]!)
            .map((it) => ({ itemId: it._id, name: it.name, unitPaise: it.pricePaise, qty: 1 }));
          const subtotalPaise = lines.reduce((s, l) => s + l.unitPaise * l.qty, 0);
          return {
            restaurantId: rid,
            number: i + 1,
            tableLabel: `T${(i % 5) + 1}`,
            status: "paid" as const,
            items: lines,
            subtotalPaise,
            discountPaise: 0,
            totalPaise: subtotalPaise,
            customerId: sb.custIdx !== null ? custDocs[sb.custIdx]!._id : null,
            rewardId: null,
            stampEnrollmentId: null,
            businessDate: getBusinessDate(dt),
            paidAt: dt,
            createdBy: "seed",
            version: 2,
          };
        });
        await getBillModel().insertMany(docsToInsert);
        await getCounterModel().updateOne(
          { restaurantId: rid, name: "billNumber" },
          { $set: { value: docsToInsert.length } },
          { upsert: true },
        );
      }
    }
  }

  // Ensure demo owner/staff accounts exist when explicitly passed via env (never hardcoded secrets!).
  const ownerPhone = "9876500001";
  const ownerPass = process.env.DEMO_OWNER_PASSWORD;
  if (ownerPass && ownerPass.length >= 10) {
    const username = buildStaffUsername(tenant.id, ownerPhone);
    const existingOwner = await getAuthStateModel().findOne({ username }).lean();
    if (!existingOwner) {
      await provisionUserAccount({
        username,
        name: "Tamra Owner",
        phoneE164: `+91${ownerPhone}`,
        restaurantId: tenant.id,
        role: "owner",
        secret: ownerPass,
        mustChangeSecret: false,
      });
      logger.info({ phone: ownerPhone }, "created demo owner account");
    }
  }

  const staffPhone = "9876500002";
  const staffPass = process.env.DEMO_STAFF_PASSWORD;
  if (staffPass && staffPass.length >= 10) {
    const username = buildStaffUsername(tenant.id, staffPhone);
    const existingStaff = await getAuthStateModel().findOne({ username }).lean();
    if (!existingStaff) {
      await provisionUserAccount({
        username,
        name: "Tamra Staff",
        phoneE164: `+91${staffPhone}`,
        restaurantId: tenant.id,
        role: "staff",
        secret: staffPass,
        mustChangeSecret: false,
      });
      logger.info({ phone: staffPhone }, "created demo staff account");
    }
  }

  if (process.env.APP_ENV !== "production") {
    const existingTables = await getTableModel().countDocuments({ restaurantId: rid });
    if (existingTables === 0) {
      await getTableModel().insertMany(
        [1, 2, 3, 4].map((num) => ({
          restaurantId: rid,
          label: `T${num}`,
          qrTokenHash: crypto
            .createHash("sha256")
            .update(`tamra-demo-table-${num}`)
            .digest("hex"),
          active: true,
        })),
      );
    }
  }

  logger.info({ restaurantId: tenant.id, domain: "demo.localhost" }, "Tamra demo seeded");
}

main()
  .catch((err: unknown) => {
    logger.error({ err: err instanceof Error ? err.message : "unknown" }, "seed-demo-tamra failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDb();
  });
