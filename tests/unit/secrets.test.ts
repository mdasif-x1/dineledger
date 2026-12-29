import { describe, expect, it } from "vitest";
import {
  canonicalRequestHash,
  generateRedeemCode,
  generateTemporaryPassword,
  generateTemporaryPin,
} from "@/lib/secrets";

describe("lib/secrets", () => {
  it("generates 6-digit numeric PINs with zero-padding support", () => {
    for (let i = 0; i < 30; i++) {
      expect(generateTemporaryPin()).toMatch(/^\d{6}$/);
    }
  });

  it("generates >=10 char temporary passwords and rejects short lengths", () => {
    expect(generateTemporaryPassword(12)).toMatch(/^[A-Za-z0-9]{12}$/);
    expect(() => generateTemporaryPassword(8)).toThrow(/10 characters/);
  });

  it("generates 6-char redeem codes using unambiguous alphabet (no 0/O/1/I/L)", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateRedeemCode(6);
      expect(code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
    }
  });

  it("produces canonical hashes independent of object key order", () => {
    expect(canonicalRequestHash({ a: 1, b: { x: 2, y: 3 } })).toBe(
      canonicalRequestHash({ b: { y: 3, x: 2 }, a: 1 }),
    );
    expect(canonicalRequestHash({ a: 1 })).not.toBe(canonicalRequestHash({ a: 2 }));
  });
});
