import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { connectDb } from "./db";
import type { AppRole } from "./routeRegistry";

// Auth security metadata (lockout, 72 h temp secret expiry, active flag).
// Exempt from tenantPlugin because platform admins have restaurantId: null
// and usernames are globally unique composite strings (TRD §4 & §5).

export const TEMP_SECRET_TTL_MS = 72 * 60 * 60 * 1000; // 72 hours (PRD §4.5, TRD §5)
export const LOCKOUT_FIRST_MS = 15 * 60 * 1000; // 15 minutes after 5 fails
export const LOCKOUT_REPEAT_MS = 60 * 60 * 1000; // 1 hour if again within 24 hours
export const LOCKOUT_WINDOW_MS = 24 * 60 * 60 * 1000;
export const LOCKOUT_THRESHOLD = 5;

const authStateSchema = new Schema(
  {
    username: { type: String, required: true },
    restaurantId: { type: Schema.Types.ObjectId, default: null },
    role: {
      type: String,
      enum: ["customer", "staff", "owner", "platform_admin"],
      required: true,
    },
    authUserId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true }, // E.164
    active: { type: Boolean, required: true, default: true },
    mustChangeSecret: { type: Boolean, required: true, default: false },
    tempSecretExpiresAt: { type: Date, default: null },
    failedAttempts: { type: Number, required: true, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLockoutAt: { type: Date, default: null },
    // AES-256-GCM encrypted Base32 TOTP secret (platform_admin only; never plaintext).
    totpSecretEnc: { type: String, default: null },
  },
  { collection: "authStates", timestamps: true, versionKey: false },
);

authStateSchema.index({ username: 1 }, { unique: true });
authStateSchema.index({ authUserId: 1 }, { unique: true });
authStateSchema.index({ restaurantId: 1, role: 1 });

export type AuthStateDoc = InferSchemaType<typeof authStateSchema>;

export function getAuthStateModel(): Model<AuthStateDoc> {
  const existing = mongoose.models.AuthState as Model<AuthStateDoc> | undefined;
  return existing ?? mongoose.model<AuthStateDoc>("AuthState", authStateSchema);
}

export async function getAuthStateByUsername(username: string) {
  await connectDb();
  return getAuthStateModel().findOne({ username }).lean();
}

export async function getAuthStateByUserId(authUserId: string) {
  await connectDb();
  return getAuthStateModel().findOne({ authUserId }).lean();
}

export async function createAuthState(params: {
  username: string;
  restaurantId: string | null;
  role: AppRole;
  authUserId: string;
  name: string;
  phone: string;
  mustChangeSecret: boolean;
  totpSecretEnc?: string | null;
  now?: Date;
}) {
  await connectDb();
  const now = params.now ?? new Date();
  const [doc] = await getAuthStateModel().create([
    {
      username: params.username,
      restaurantId: params.restaurantId ? new mongoose.Types.ObjectId(params.restaurantId) : null,
      role: params.role,
      authUserId: params.authUserId,
      name: params.name,
      phone: params.phone,
      active: true,
      mustChangeSecret: params.mustChangeSecret,
      tempSecretExpiresAt: params.mustChangeSecret ? new Date(now.getTime() + TEMP_SECRET_TTL_MS) : null,
      failedAttempts: 0,
      lockedUntil: null,
      lastLockoutAt: null,
      totpSecretEnc: params.totpSecretEnc ?? null,
    },
  ]);
  return doc;
}

export async function recordFailedLogin(username: string, now: Date = new Date()): Promise<{
  lockedNow: boolean;
  lockDurationSeconds: number;
}> {
  await connectDb();
  // Single atomic increment prevents lost updates under parallel brute-force bursts.
  const incremented = await getAuthStateModel()
    .findOneAndUpdate(
      { username },
      { $inc: { failedAttempts: 1 } },
      { returnDocument: "after" },
    )
    .lean();
  if (!incremented) return { lockedNow: false, lockDurationSeconds: 0 };

  if (incremented.failedAttempts >= LOCKOUT_THRESHOLD) {
    const repeatWithin24h =
      incremented.lastLockoutAt !== null &&
      incremented.lastLockoutAt !== undefined &&
      now.getTime() - new Date(incremented.lastLockoutAt).getTime() <= LOCKOUT_WINDOW_MS;
    const lockMs = repeatWithin24h ? LOCKOUT_REPEAT_MS : LOCKOUT_FIRST_MS;
    const locked = await getAuthStateModel()
      .findOneAndUpdate(
        { _id: incremented._id, failedAttempts: { $gte: LOCKOUT_THRESHOLD } },
        {
          $set: {
            failedAttempts: 0,
            lockedUntil: new Date(now.getTime() + lockMs),
            lastLockoutAt: now,
          },
        },
        { returnDocument: "after" },
      )
      .lean();
    if (locked) {
      return { lockedNow: true, lockDurationSeconds: Math.ceil(lockMs / 1000) };
    }
    const fresh = await getAuthStateModel().findById(incremented._id).lean();
    if (fresh?.lockedUntil && new Date(fresh.lockedUntil).getTime() > now.getTime()) {
      return {
        lockedNow: true,
        lockDurationSeconds: Math.max(
          1,
          Math.ceil((new Date(fresh.lockedUntil).getTime() - now.getTime()) / 1000),
        ),
      };
    }
  }

  return { lockedNow: false, lockDurationSeconds: 0 };
}

export async function recordSuccessfulLogin(authUserId: string): Promise<void> {
  await connectDb();
  await getAuthStateModel().updateOne(
    { authUserId },
    { $set: { failedAttempts: 0, lockedUntil: null } },
  );
}

export async function unlockAuthState(authUserId: string): Promise<void> {
  await connectDb();
  await getAuthStateModel().updateOne(
    { authUserId },
    { $set: { failedAttempts: 0, lockedUntil: null } },
  );
}

export async function markSecretReset(authUserId: string, now: Date = new Date()): Promise<void> {
  await connectDb();
  await getAuthStateModel().updateOne(
    { authUserId },
    {
      $set: {
        mustChangeSecret: true,
        tempSecretExpiresAt: new Date(now.getTime() + TEMP_SECRET_TTL_MS),
        failedAttempts: 0,
        lockedUntil: null,
      },
    },
  );
}

export async function markSecretChanged(authUserId: string): Promise<void> {
  await connectDb();
  await getAuthStateModel().updateOne(
    { authUserId },
    { $set: { mustChangeSecret: false, tempSecretExpiresAt: null } },
  );
}

export async function listStaffAuthStates(restaurantId: string) {
  await connectDb();
  return getAuthStateModel()
    .find({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      role: { $in: ["staff", "owner"] },
    })
    .sort({ createdAt: -1 })
    .lean();
}

export async function syncAuthStateIndexes(): Promise<void> {
  await connectDb();
  await getAuthStateModel().syncIndexes();
}
