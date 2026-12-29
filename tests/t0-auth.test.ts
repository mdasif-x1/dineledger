import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { username } from "better-auth/plugins";
import { startTestMongo, type TestMongoHandle } from "./helpers/mongo";

// TRD section 5: Argon2id 19 MiB, 2 iterations, parallelism 1, max 4 concurrent hashes.
const ARGON_OPTS = {
  algorithm: 2 as const,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

const MAX_CONCURRENT_HASHES = 4;
let activeHashes = 0;
const waitQueue: Array<() => void> = [];

async function withHashSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeHashes >= MAX_CONCURRENT_HASHES) {
    await new Promise<void>((resolve) => waitQueue.push(resolve));
  }
  activeHashes++;
  try {
    return await fn();
  } finally {
    activeHashes--;
    waitQueue.shift()?.();
  }
}

let mongoHandle: TestMongoHandle;
let mongoClient: MongoClient;

describe("T0: Better Auth + Argon2id + disabled public endpoints proof", () => {
  beforeAll(async () => {
    mongoHandle = await startTestMongo("t0_auth_proof");
    mongoClient = new MongoClient(mongoHandle.uri);
    await mongoClient.connect();
    const db = mongoClient.db("t0_auth_proof");
    await db.dropDatabase();
    // Pre-create auth collections before Better Auth runs transactions (prevents
    // MongoDB WriteConflict code 112 "catalog changes" on first write; mirrored in sync-indexes).
    await Promise.all([
      db.createCollection("user"),
      db.createCollection("account"),
      db.createCollection("session"),
    ]);
  });

  afterAll(async () => {
    if (mongoClient) {
      await mongoClient.db("t0_auth_proof").dropDatabase();
      await mongoClient.close();
    }
    if (mongoHandle) await mongoHandle.stop();
  });

  it("supports 37-char composite username, 6-digit PIN with Argon2id, DB sessions, and disables public paths", async () => {
    const db = mongoClient.db("t0_auth_proof");
    const secret = crypto.randomBytes(32).toString("base64url");

    const auth = betterAuth({
      database: mongodbAdapter(db, { client: mongoClient }),
      secret,
      baseURL: "http://demo.localhost:3000",
      emailAndPassword: {
        enabled: true,
        // Never auto-sign-in when staff/owner provisions a customer account server-side.
        autoSignIn: false,
        minPasswordLength: 6,
        maxPasswordLength: 128,
        password: {
          hash: (pw) => withHashSlot(() => argonHash(pw, ARGON_OPTS)),
          verify: ({ hash, password }) => withHashSlot(() => argonVerify(hash, password)),
        },
      },
      disabledPaths: [
        "/sign-up/email",
        "/sign-in/email",
        "/sign-in/username",
        "/is-username-available",
        "/update-user",
      ],
      plugins: [
        username({
          minUsernameLength: 12,
          maxUsernameLength: 40,
        }),
      ],
      user: {
        additionalFields: {
          restaurantId: { type: "string", required: false, input: false },
          role: { type: "string", required: false, input: false },
          mustChangeSecret: { type: "boolean", required: false, input: false },
        },
      },
      session: {
        expiresIn: 60 * 60 * 24 * 30,
      },
    });

    const restaurantId = "676f1234567890abcdef1234"; // 24-char ObjectId hex
    const phone10 = "9876543210";
    const compositeUsername = `c_${restaurantId}_${phone10}`; // 37 chars
    expect(compositeUsername.length).toBe(37);
    expect(compositeUsername.length).toBeLessThanOrEqual(40);

    // 1. Public HTTP paths must be blocked (404).
    const publicPaths = [
      "/api/auth/sign-up/email",
      "/api/auth/sign-in/email",
      "/api/auth/sign-in/username",
      "/api/auth/is-username-available",
    ];
    for (const p of publicPaths) {
      const req = new Request(`http://demo.localhost:3000${p}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://demo.localhost:3000" },
        body: JSON.stringify({ username: compositeUsername, email: "x@users.invalid", password: "123456" }),
      });
      const res = await auth.handler(req);
      expect(res.status, `Expected public endpoint ${p} to be disabled`).toBe(404);
    }

    // 2. Server-side creation via auth.api works even when HTTP public sign-up is disabled.
    const created = await auth.api.signUpEmail({
      body: {
        name: "Aarav Test",
        email: `${compositeUsername}@users.invalid`,
        password: "482910",
        username: compositeUsername,
      },
    });
    expect(created.user).toBeDefined();

    // 3. Stored password hash must be Argon2id ($argon2id$...) and never plaintext.
    // Better Auth's MongoDB adapter stores userId as ObjectId.
    const userObjectId = ObjectId.isValid(created.user.id)
      ? new ObjectId(created.user.id)
      : created.user.id;
    const accountDoc = await db.collection("account").findOne({ userId: userObjectId });
    expect(accountDoc?.password).toBeTypeOf("string");
    expect(String(accountDoc?.password)).toMatch(/^\$argon2id\$/);
    expect(String(accountDoc?.password)).not.toContain("482910");

    // 4. Server-side sign-in by composite username creates a persisted DB session.
    const signInRes = await auth.api.signInUsername({
      body: { username: compositeUsername, password: "482910" },
      returnHeaders: true,
    });
    expect(signInRes.response.user.id).toBe(created.user.id);
    const sessionsCount = await db.collection("session").countDocuments({ userId: userObjectId });
    expect(sessionsCount).toBe(1);

    // 5. Wrong 6-digit PIN is rejected.
    await expect(
      auth.api.signInUsername({
        body: { username: compositeUsername, password: "000000" },
      }),
    ).rejects.toThrow();
  });
});
