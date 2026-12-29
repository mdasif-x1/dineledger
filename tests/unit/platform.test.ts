import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { parseEnv } from "@/platform/env";
import { createLogger } from "@/platform/logger";
import { AppError, toErrorResponse } from "@/platform/errors";

describe("platform/env", () => {
  const validLocal = {
    APP_ENV: "local",
    MONGODB_URI: "mongodb://127.0.0.1:27027/dineledger?replicaSet=rs0",
    AUTH_SECRET: "a".repeat(32),
    PLATFORM_DOMAIN: "ADMIN.LOCALHOST:3000",
  };

  it("accepts valid config and lowercases PLATFORM_DOMAIN", () => {
    const parsed = parseEnv(validLocal);
    expect(parsed.PLATFORM_DOMAIN).toBe("admin.localhost:3000");
    expect(parsed.LOG_LEVEL).toBe("info");
  });

  it("rejects short AUTH_SECRET, bad Mongo URI, and missing production Cloudinary vars", () => {
    expect(() => parseEnv({ ...validLocal, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
    expect(() => parseEnv({ ...validLocal, MONGODB_URI: "postgres://bad" })).toThrow(/MONGODB_URI/);
    expect(() => parseEnv({ ...validLocal, APP_ENV: "production" })).toThrow(/CLOUDINARY/);
  });
});

describe("platform/logger", () => {
  it("redacts secrets, PINs, cookies, and phone numbers", () => {
    const chunks: string[] = [];
    const dest = new Writable({
      write(chunk, _enc, cb) {
        chunks.push(String(chunk));
        cb();
      },
    });
    const log = createLogger({ level: "info", destination: dest });
    log.info(
      {
        requestId: "req-12345678",
        phone: "+919876543210",
        temporaryPin: "482910",
        nested: { password: "supersecretpassword", cookie: "sid=abc" },
      },
      "login attempt",
    );

    const output = chunks.join("");
    expect(output).toContain("req-12345678");
    expect(output).not.toContain("9876543210");
    expect(output).not.toContain("482910");
    expect(output).not.toContain("supersecretpassword");
    expect(output).not.toContain("sid=abc");
    expect(output).toContain("[REDACTED]");
  });
});

describe("platform/errors", () => {
  it("maps AppError and unknown errors to the TRD §9 envelope", () => {
    const known = toErrorResponse(
      new AppError("RATE_LIMITED", "Too many requests", { retryAfterSeconds: 30 }),
      "req-1",
    );
    expect(known).toEqual({
      status: 429,
      retryAfter: 30,
      body: { error: { code: "RATE_LIMITED", message: "Too many requests", requestId: "req-1" } },
    });

    const unknown = toErrorResponse(new Error("internal stack detail"), "req-2");
    expect(unknown.status).toBe(500);
    expect(unknown.body.error.code).toBe("INTERNAL");
    expect(unknown.body.error.message).not.toContain("stack detail");
  });
});
