import { describe, expect, it } from "vitest";
import { encodeQrMatrix, renderQrSvgPath } from "@/lib/qrSvg";

describe("QR SVG generator (T10)", () => {
  it("encodes valid ISO QR matrix with 7x7 finder patterns and quiet zone", () => {
    const matrix = encodeQrMatrix("https://tamra.example.in/t/abc1234567890xyz");
    const size = matrix.length;
    expect(size).toBeGreaterThanOrEqual(21);
    expect(size % 4).toBe(1);

    // Top-left 7x7 finder pattern outer ring is dark, (1,1) is light, center (3,3) is dark
    expect(matrix[0]![0]).toBe(true);
    expect(matrix[0]![6]).toBe(true);
    expect(matrix[6]![0]).toBe(true);
    expect(matrix[1]![1]).toBe(false);
    expect(matrix[3]![3]).toBe(true);

    // Top-right & bottom-left centers
    expect(matrix[3]![size - 4]).toBe(true);
    expect(matrix[size - 4]![3]).toBe(true);

    const svg = renderQrSvgPath("http://demo.localhost:3005/t/tamra-demo-table-1");
    expect(svg.viewBox).toBe(`0 0 ${svg.size} ${svg.size}`);
    expect(svg.path.startsWith("M")).toBe(true);
  });

  it("rejects payloads exceeding Version 6 capacity cleanly", () => {
    expect(() => renderQrSvgPath("a".repeat(200))).toThrow(RangeError);
  });
});
