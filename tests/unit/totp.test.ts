import { describe, expect, it } from "vitest";
import {
  buildOtpAuthUri,
  computeTotpCode,
  generateTotpBase32Secret,
  verifyTotpCode,
} from "@/lib/totp";

describe("lib/totp (RFC 6238)", () => {
  it("generates Base32 secrets, verifies within ±1 window, and rejects bad codes", () => {
    const secret = generateTotpBase32Secret(20);
    expect(secret).toMatch(/^[A-Z2-7]+$/);

    const now = 1_767_000_000_000;
    const current = computeTotpCode(secret, now);
    const prev = computeTotpCode(secret, now, -1);
    const next = computeTotpCode(secret, now, 1);
    const tooOld = computeTotpCode(secret, now, -3);

    expect(verifyTotpCode(secret, current, now)).toBe(true);
    expect(verifyTotpCode(secret, prev, now)).toBe(true);
    expect(verifyTotpCode(secret, next, now)).toBe(true);
    if (tooOld !== current && tooOld !== prev && tooOld !== next) {
      expect(verifyTotpCode(secret, tooOld, now)).toBe(false);
    }
    expect(verifyTotpCode(secret, "abcdef", now)).toBe(false);
  });

  it("matches RFC 6238 standard SHA-1 test vector", () => {
    // ASCII "12345678901234567890" in Base32 is GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ.
    const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    // At t = 59s, step = 1, 6-digit truncation of RFC 6238 94287082 is 287082.
    expect(computeTotpCode(rfcSecret, 59_000)).toBe("287082");
    expect(
      buildOtpAuthUri({ issuer: "DineLedger Admin", accountName: "+919876543210", secret: rfcSecret }),
    ).toContain("otpauth://totp/DineLedger%20Admin%3A%2B919876543210");
  });
});
