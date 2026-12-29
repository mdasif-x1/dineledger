import { describe, expect, it } from "vitest";
import { getContrastRatio, pickReadableTextColor, validateThemeContrast } from "@/lib/contrast";

describe("lib/contrast (WCAG 2.2 AA)", () => {
  it("validates the Editorial preset palette from DESIGN.md §3", () => {
    expect(
      validateThemeContrast({ primary: "#8E1230", accent: "#F2B705" }),
    ).toEqual({ ok: true, failures: [] });
  });

  it("confirms gold #F2B705 uses dark text and fails contrast on cream #FBF6EE", () => {
    expect(pickReadableTextColor("#F2B705")).toBe("#1C1917");
    expect(getContrastRatio("#F2B705", "#FBF6EE")).toBeLessThan(4.5);
    expect(getContrastRatio("#F2B705", "#8E1230")).toBeGreaterThanOrEqual(4.5);
  });

  it("rejects low-contrast custom primary colors server-side", () => {
    const result = validateThemeContrast({ primary: "#E5E5E5", accent: "#F2B705" });
    expect(result.ok).toBe(false);
    expect(result.failures.length).toBeGreaterThan(0);
  });
});
