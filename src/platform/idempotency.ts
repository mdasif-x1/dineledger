import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { canonicalRequestHash } from "@/lib/secrets";
import { connectDb } from "./db";
import { AppError } from "./errors";
import { tenantPlugin } from "./tenantPlugin";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const UUID_KEY_REGEX = /^[A-Za-z0-9_-]{8,128}$/;

const idempotencyKeySchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    route: { type: String, required: true },
    key: { type: String, required: true },
    requestHash: { type: String, required: true },
    response: { type: Schema.Types.Mixed, default: null },
    status: { type: Number, required: true, default: 200 },
    expiresAt: { type: Date, required: true },
  },
  { collection: "idempotencyKeys", timestamps: true, versionKey: false },
);

idempotencyKeySchema.plugin(tenantPlugin);
idempotencyKeySchema.index({ restaurantId: 1, key: 1 }, { unique: true });
idempotencyKeySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type IdempotencyKeyDoc = InferSchemaType<typeof idempotencyKeySchema>;

export function getIdempotencyModel(): Model<IdempotencyKeyDoc> {
  const existing = mongoose.models.IdempotencyKey as Model<IdempotencyKeyDoc> | undefined;
  return existing ?? mongoose.model<IdempotencyKeyDoc>("IdempotencyKey", idempotencyKeySchema);
}

export function requireIdempotencyKey(request: Request): string {
  const raw = request.headers.get("idempotency-key")?.trim() ?? "";
  if (!UUID_KEY_REGEX.test(raw)) {
    throw new AppError("VALIDATION", "Valid Idempotency-Key header is required.");
  }
  return raw;
}

export async function lookupIdempotency<T>(
  restaurantId: string,
  route: string,
  key: string,
  body: unknown,
  session?: mongoose.ClientSession,
): Promise<{ hit: true; response: T; status: number } | { hit: false; requestHash: string }> {
  await connectDb();
  const requestHash = canonicalRequestHash({ route, body });
  const existing = await getIdempotencyModel()
    .findOne(
      { restaurantId: new mongoose.Types.ObjectId(restaurantId), key },
      null,
      session ? { session } : undefined,
    )
    .lean();

  if (!existing) {
    return { hit: false, requestHash };
  }
  if (existing.route !== route || existing.requestHash !== requestHash) {
    throw new AppError(
      "IDEMPOTENCY_MISMATCH",
      "This Idempotency-Key was already used with a different request payload.",
    );
  }
  return {
    hit: true,
    response: existing.response as T,
    status: existing.status,
  };
}

export async function saveIdempotency(
  params: {
    restaurantId: string;
    route: string;
    key: string;
    requestHash: string;
    response: unknown;
    status?: number;
  },
  session?: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  await getIdempotencyModel().create(
    [
      {
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        route: params.route,
        key: params.key,
        requestHash: params.requestHash,
        response: params.response,
        status: params.status ?? 200,
        expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
      },
    ],
    session ? { session } : undefined,
  );
}

export async function syncIdempotencyIndexes(): Promise<void> {
  await connectDb();
  await getIdempotencyModel().syncIndexes();
}
