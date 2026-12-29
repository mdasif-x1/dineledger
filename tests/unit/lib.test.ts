import { describe, expect, it } from "vitest";
import { computeRewardPaise, formatInr, parseRupeesToPaise } from "@/lib/money";
import {
  addDaysToBusinessDate,
  getBusinessDate,
  getIstHour,
  getMomComparisonRanges,
  getOpenStatus,
  isWithinOfferWindow,
} from "@/lib/time";
import { buildWaLink, maskPhone, normalizeIndianPhone } from "@/lib/phone";
import { escapeCsvCell, formatCsvRow } from "@/lib/csv";

describe("lib/money", () => {
  it("parses human rupee strings into exact integer paise", () => {
    expect(parseRupeesToPaise("240")).toBe(24000);
    expect(parseRupeesToPaise("₹ 1,250.50")).toBe(125050);
    expect(parseRupeesToPaise("99.5")).toBe(9950);
    expect(parseRupeesToPaise("0", { allowZero: true })).toBe(0);
    expect(parseRupeesToPaise("0")).toBeNull();
    expect(parseRupeesToPaise("-50")).toBeNull();
    expect(parseRupeesToPaise("12.345")).toBeNull();
    expect(parseRupeesToPaise("abc")).toBeNull();
  });

  it("formats INR using Indian grouping without .00 noise on whole rupees", () => {
    expect(formatInr(24000)).toBe("₹240");
    expect(formatInr(12500000)).toBe("₹1,25,000");
    expect(formatInr(12550)).toBe("₹125.50");
  });

  it("computes rewards rounded down to whole rupees with floor and cap (PRD §4.4)", () => {
    expect(
      computeRewardPaise({ spendPaise: 253000, rateBps: 600, floorPaise: 0, capPaise: 30000 }),
    ).toBe(15100); // ₹151.80 -> floor ₹151
    expect(
      computeRewardPaise({ spendPaise: 100000, rateBps: 600, floorPaise: 10000, capPaise: 30000 }),
    ).toBe(10000); // ₹60 -> raised to floor ₹100
    expect(
      computeRewardPaise({ spendPaise: 1000000, rateBps: 600, floorPaise: 0, capPaise: 30000 }),
    ).toBe(30000); // ₹600 -> capped at ₹300
    expect(
      computeRewardPaise({ spendPaise: 100000, rateBps: 600, floorPaise: 0, capPaise: 0 }),
    ).toBe(0);
  });
});

describe("lib/time (Asia/Kolkata)", () => {
  it("converts UTC timestamps near midnight to IST business dates and hours", () => {
    // 2026-12-29T19:00:00Z == 2026-12-30T00:30:00+05:30 (IST)
    const utc = new Date("2026-12-29T19:00:00Z");
    expect(getBusinessDate(utc)).toBe("2026-12-30");
    expect(getIstHour(utc)).toBe(0);
    expect(addDaysToBusinessDate("2026-12-30", 3)).toBe("2027-01-02");
  });

  it("computes fair MTD vs previous-month day-clamped MoM ranges", () => {
    // 2026-03-31 IST vs Feb 2026 (non-leap, ends 28th)
    const march31 = new Date("2026-03-31T06:00:00Z");
    expect(getMomComparisonRanges(march31)).toEqual({
      current: { from: "2026-03-01", to: "2026-03-31" },
      previous: { from: "2026-02-01", to: "2026-02-28" },
    });

    // 2026-01-05 IST vs Dec 2025 1..5
    const jan5 = new Date("2026-01-05T06:00:00Z");
    expect(getMomComparisonRanges(jan5)).toEqual({
      current: { from: "2026-01-01", to: "2026-01-05" },
      previous: { from: "2025-12-01", to: "2025-12-05" },
    });
  });

  it("evaluates offer windows in IST", () => {
    // 2026-12-29T19:00:00Z == 2026-12-30 IST
    const now = new Date("2026-12-29T19:00:00Z");
    expect(isWithinOfferWindow("2026-12-30", "2026-12-31", now)).toBe(true);
    expect(isWithinOfferWindow("2026-12-20", "2026-12-29", now)).toBe(false);
  });

  it("handles standard and overnight opening hours in IST", () => {
    const hours = [
      { day: 5, open: "18:00", close: "01:00" }, // Fri 18:00 -> Sat 01:00 IST
      { day: 6, open: "11:00", close: "23:00" },
    ];
    // Sat 2026-12-26 00:30 IST == 2026-12-25T19:00:00Z
    expect(getOpenStatus(hours, new Date("2026-12-25T19:00:00Z"))).toEqual({
      isOpen: true,
      label: "Open now · until 01:00",
    });
    // Sat 10:00 IST == 2026-12-26T04:30:00Z
    expect(getOpenStatus(hours, new Date("2026-12-26T04:30:00Z"))).toEqual({
      isOpen: false,
      label: "Closed · opens 11:00",
    });
  });
});

describe("lib/phone", () => {
  it("normalizes Indian mobile inputs to E.164 and rejects invalid values", () => {
    expect(normalizeIndianPhone("9876543210")).toEqual({ e164: "+919876543210", phone10: "9876543210" });
    expect(normalizeIndianPhone("098765 43210")).toEqual({ e164: "+919876543210", phone10: "9876543210" });
    expect(normalizeIndianPhone("+91 98765-43210")).toEqual({ e164: "+919876543210", phone10: "9876543210" });
    expect(normalizeIndianPhone("1234567890")).toBeNull();
    expect(normalizeIndianPhone("987654")).toBeNull();
  });

  it("masks phone numbers and builds safe wa.me links", () => {
    expect(maskPhone("+919876543210")).toBe("+91XXXXXX3210");
    expect(buildWaLink("+919876543210", "Your PIN: 482910")).toBe(
      "https://wa.me/919876543210?text=Your%20PIN%3A%20482910",
    );
  });
});

describe("lib/csv", () => {
  it("neutralizes spreadsheet formula injection and escapes RFC 4180 chars", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(escapeCsvCell("-1+1")).toBe("'-1+1");
    expect(escapeCsvCell("@evil")).toBe("'@evil");
    expect(escapeCsvCell("\tfoo")).toBe("'\tfoo");
    expect(escapeCsvCell("\rfoo")).toBe('"\'\rfoo"');
    expect(escapeCsvCell('Paneer, "Tikka"')).toBe('"Paneer, ""Tikka"""');
    expect(formatCsvRow(["Item", "Price"])).toBe("Item,Price\r\n");
  });
});
