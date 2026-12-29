import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { twoFactor } from "better-auth/plugins/two-factor";
import { username } from "better-auth/plugins/username";
import { ObjectId } from "mongodb";
import { connectDb } from "./db";
import { getEnv } from "./env";
import type { AppRole } from "./routeRegistry";

// TRD §5: Argon2id 19 MiB, 2 iterations, parallelism 1, max 4 concurrent hashes.
const ARGON_OPTS = {
  algorithm: 2 as const,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

const MAX_CONCURRENT_HASHES = 4;
let activeHashes = 0;
const hashQueue: Array<() => void> = [];

async function withHashSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeHashes >= MAX_CONCURRENT_HASHES) {
    await new Promise<void>((resolve) => hashQueue.push(resolve));
  }
  activeHashes++;
  try {
    return await fn();
  } finally {
    activeHashes--;
    hashQueue.shift()?.();
  }
}

export function hashSecret(secret: string): Promise<string> {
  return withHashSlot(() => argonHash(secret, ARGON_OPTS));
}

export function verifySecret(hash: string, secret: string): Promise<boolean> {
  return withHashSlot(() => argonVerify(hash, secret));
}

// Dummy hash used to equalize timing when a login targets a non-existent account.
let cachedDummyHash: string | null = null;
export async function verifyDummySecret(secret: string): Promise<void> {
  if (!cachedDummyHash) {
    cachedDummyHash = await hashSecret("dummy-timing-equalizer-value");
  }
  await verifySecret(cachedDummyHash, secret).catch(() => false);
}

// Composite username builders (TRD §5): max 37 chars with 24-char ObjectId + 10-digit phone.
export function buildCustomerUsername(restaurantId: string, phone10: string): string {
  return `c_${restaurantId}_${phone10}`;
}

export function buildStaffUsername(restaurantId: string, phone10: string): string {
  return `s_${restaurantId}_${phone10}`;
}

export function buildPlatformAdminUsername(phone10: string): string {
  return `p_${phone10}`;
}

// Role-specific session TTLs (TRD §5).
export const ROLE_SESSION_TTL_MS: Record<AppRole, number> = {
  customer: 30 * 24 * 60 * 60 * 1000, // 30 days
  staff: 12 * 60 * 60 * 1000, // 12 hours
  owner: 7 * 24 * 60 * 60 * 1000, // 7 days
  platform_admin: 12 * 60 * 60 * 1000, // 12 hours
};

// Better Auth stores userId as ObjectId via @better-auth/mongo-adapter (verified in T0).
export function toAuthUserQueryId(userId: string): ObjectId | string {
  return ObjectId.isValid(userId) && userId.length === 24 ? new ObjectId(userId) : userId;
}

type AuthInstance = ReturnType<typeof createAuthInstance>;

function createAuthInstance(
  db: NonNullable<Awaited<ReturnType<typeof connectDb>>["connection"]["db"]>,
  client: ReturnType<Awaited<ReturnType<typeof connectDb>>["connection"]["getClient"]>,
) {
  const env = getEnv();
  return betterAuth({
    appName: "DineLedger",
    database: mongodbAdapter(db, { client }),
    secret: env.AUTH_SECRET,
    baseURL: env.APP_ENV === "local" ? "http://localhost:3000" : `https://${env.PLATFORM_DOMAIN}`,
    emailAndPassword: {
      enabled: true,
      // Crucial T0 catch: never auto-sign-in when staff/owner provisions accounts server-side.
      autoSignIn: false,
      minPasswordLength: 6,
      maxPasswordLength: 128,
      password: {
        hash: (pw) => hashSecret(pw),
        verify: ({ hash, password }) => verifySecret(hash, password),
      },
    },
    disabledPaths: [
      "/sign-up/email",
      "/sign-in/email",
      "/sign-in/username",
      "/is-username-available",
      "/update-user",
      "/change-password",
      "/change-email",
      "/forget-password",
      "/reset-password",
    ],
    plugins: [
      username({
        minUsernameLength: 12,
        maxUsernameLength: 40,
      }),
      twoFactor({
        issuer: "DineLedger Admin",
      }),
    ],
    session: {
      expiresIn: 60 * 60 * 24 * 30, // Upper bound; narrowed per role immediately after login.
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      useSecureCookies: env.APP_ENV !== "local",
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: env.APP_ENV !== "local",
      },
    },
  });
}

let cachedAuth: AuthInstance | null = null;
let cachedDbName: string | null = null;

export async function getAuth(): Promise<AuthInstance> {
  const mongooseInstance = await connectDb();
  const db = mongooseInstance.connection.db;
  if (!db) throw new Error("MongoDB handle unavailable while initializing Better Auth");

  if (!cachedAuth || cachedDbName !== db.databaseName) {
    cachedAuth = createAuthInstance(db, mongooseInstance.connection.getClient());
    cachedDbName = db.databaseName;
  }
  return cachedAuth;
}

export function resetAuthCacheForTests(): void {
  cachedAuth = null;
  cachedDbName = null;
}

/** Updates a freshly created credential hash atomically (Argon2id + max-4 slot). */
export async function replaceCredentialHash(userId: string, newSecret: string): Promise<void> {
  const mongooseInstance = await connectDb();
  const db = mongooseInstance.connection.db;
  if (!db) throw new Error("MongoDB handle unavailable");

  const hashed = await hashSecret(newSecret);
  const res = await db.collection("account").updateOne(
    { userId: toAuthUserQueryId(userId), providerId: "credential" },
    { $set: { password: hashed, updatedAt: new Date() } },
  );
  if (res.matchedCount === 0) {
    throw new Error("Credential account not found for user");
  }
}

export async function verifyUserCredential(userId: string, secret: string): Promise<boolean> {
  const mongooseInstance = await connectDb();
  const db = mongooseInstance.connection.db;
  if (!db) throw new Error("MongoDB handle unavailable");

  const account = await db.collection("account").findOne(
    { userId: toAuthUserQueryId(userId), providerId: "credential" },
    { projection: { password: 1 } },
  );
  if (!account || typeof account.password !== "string") return false;
  return verifySecret(account.password, secret);
}

export async function applyRoleSessionExpiry(sessionToken: string, role: AppRole): Promise<void> {
  const mongooseInstance = await connectDb();
  const db = mongooseInstance.connection.db;
  if (!db) throw new Error("MongoDB handle unavailable");

  const expiresAt = new Date(Date.now() + ROLE_SESSION_TTL_MS[role]);
  await db.collection("session").updateOne(
    { token: sessionToken },
    { $set: { expiresAt } },
  );
}

/** Revokes ALL persisted database sessions for a user (reset, change, deactivation). */
export async function revokeAllUserSessions(userId: string): Promise<void> {
  const mongooseInstance = await connectDb();
  const db = mongooseInstance.connection.db;
  if (!db) throw new Error("MongoDB handle unavailable");

  await db.collection("session").deleteMany({
    $or: [{ userId: toAuthUserQueryId(userId) }, { userId }],
  });
}

/** Ensures Better Auth collections exist (called from sync-indexes & tests). */
export async function ensureAuthCollections(): Promise<void> {
  const mongooseInstance = await connectDb();
  const db = mongooseInstance.connection.db;
  if (!db) throw new Error("MongoDB handle unavailable");

  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const name of ["user", "account", "session", "verification", "twoFactor"]) {
    if (!existing.has(name)) {
      await db.createCollection(name);
    }
  }
}
