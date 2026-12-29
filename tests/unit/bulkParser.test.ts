import { describe, expect, it } from "vitest";
import { analyzeBulkRows, parseBulkMenuText } from "@/modules/menu/bulkParser";

describe("menu/bulkParser", () => {
  it("parses CSV and tab-separated Excel/Sheets pastes while skipping optional headers", () => {
    const text = [
      "Category,Item,Price,Diet,Description",
      'Starters,"Paneer Tikka, Smoked",₹ 320,veg,Charred cottage cheese',
      "Mains\tButter Chicken\t440\tnon-veg\tRich tomato gravy",
      "Breads,Garlic Naan,85,,",
    ].join("\n");

    const rows = parseBulkMenuText(text);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({
      category: "Starters",
      item: "Paneer Tikka, Smoked",
      price: "₹ 320",
      diet: "veg",
      description: "Charred cottage cheese",
    });
    expect(rows[1]?.item).toBe("Butter Chicken");
    expect(rows[2]?.diet).toBe("");
  });

  it("never silently guesses veg, flags meat-as-veg warnings, detects duplicates and bad prices", () => {
    const preview = analyzeBulkRows(
      [
        { category: "Starters", item: "Crispy Corn", price: "220" }, // missing diet -> needs_diet
        { category: "Mains", item: "Chicken Tikka Masala", price: "420", diet: "veg" }, // warning!
        { category: "Mains", item: "Dal Tamra", price: "290", diet: "veg" }, // exists in DB warning
        { category: "Mains", item: "Dal Tamra", price: "290", diet: "veg" }, // duplicate in paste error
        { category: "Drinks", item: "Masala Chaas", price: "0", diet: "veg" }, // invalid price error
        { category: "Drinks", item: "Kesar Lassi", price: "120", diet: "vegan" }, // invalid diet error
      ],
      {
        categoryNames: ["Mains"],
        activeItemKeys: ["mains::dal tamra"],
      },
    );

    expect(preview.canCommit).toBe(false);
    expect(preview.rows[0]?.status).toBe("needs_diet");
    expect(preview.rows[0]?.diet).toBeNull();
    expect(preview.rows[1]?.warnings.some((w) => /meat/i.test(w))).toBe(true);
    expect(preview.rows[2]?.existsInMenu).toBe(true);
    expect(preview.rows[3]?.status).toBe("error");
    expect(preview.rows[4]?.status).toBe("error");
    expect(preview.rows[5]?.status).toBe("error");
    expect(preview.summary.newCategories).toEqual(["Starters"]);
    expect(preview.summary.needsDiet).toBe(1);
    expect(preview.summary.errors).toBe(3);
  });
});
