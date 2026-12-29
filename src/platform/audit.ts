import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { connectDb } from "./db";
import { tenantPlugin } from "./tenantPlugin";

const SENSITIVE_KEYS = new Set([
  "password",
  "pin",
  "temporaryPin",
  "temporaryPassword",
  "newPin",
  "currentPin",
  "newPassword",
  "currentPassword",
  "secret",
  "cookie",
  "authorization",
  "redeemCode",
]);

function scrubSecrets(value: unknown): unknown {
  if (value === null || value === undefined || typeof value !== "object") return value;
  if (value instanceof Date || value instanceof mongoose.Types.ObjectId) return value;
  if (Array.isArray(value)) return value.map(scrubSecrets);

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(k)) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = scrubSecrets(v);
    }
  }
  return out;
}

const auditLogSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true, index: true },
    actorId: { type: String, required: true },
    role: { type: String, required: true },
    action: { type: String, required: true },
    targetId: { type: String, default: null },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    flags: { type: [String], default: [] },
    requestId: { type: String, required: true },
    at: { type: Date, required: true, default: () => new Date() },
  },
  { collection: "auditLogs", versionKey: false },
);

auditLogSchema.plugin(tenantPlugin);
auditLogSchema.index({ restaurantId: 1, at: -1 });
auditLogSchema.index({ restaurantId: 1, action: 1, at: -1 });

export type AuditLogDoc = InferSchemaType<typeof auditLogSchema>;

export function getAuditLogModel(): Model<AuditLogDoc> {
  const existing = mongoose.models.AuditLog as Model<AuditLogDoc> | undefined;
  return existing ?? mongoose.model<AuditLogDoc>("AuditLog", auditLogSchema);
}

export interface WriteAuditInput {
  restaurantId: string;
  actorId: string;
  role: string;
  action: string;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  flags?: string[];
  requestId: string;
  at?: Date;
}

/** Append-only audit entry (TRD §6). Never throws secrets into storage. */
export async function writeAuditLog(
  input: WriteAuditInput,
  session?: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  const AuditLog = getAuditLogModel();
  await AuditLog.create(
    [
      {
        restaurantId: new mongoose.Types.ObjectId(input.restaurantId),
        actorId: input.actorId,
        role: input.role,
        action: input.action,
        targetId: input.targetId ?? null,
        before: scrubSecrets(input.before ?? null),
        after: scrubSecrets(input.after ?? null),
        flags: input.flags ?? [],
        requestId: input.requestId,
        at: input.at ?? new Date(),
      },
    ],
    session ? { session } : undefined,
  );
}

export async function listAuditLogs(
  restaurantId: string,
  options: { limit?: number; beforeId?: string } = {},
) {
  await connectDb();
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
  const filter: Record<string, unknown> = {
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  };
  if (options.beforeId && mongoose.Types.ObjectId.isValid(options.beforeId)) {
    filter._id = { $lt: new mongoose.Types.ObjectId(options.beforeId) };
  }
  const rows = await getAuditLogModel()
    .find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items.at(-1);
  return {
    items: items.map((r) => ({
      id: String(r._id),
      actorId: r.actorId,
      role: r.role,
      action: r.action,
      targetId: r.targetId ?? null,
      before: r.before ?? null,
      after: r.after ?? null,
      flags: r.flags ?? [],
      requestId: r.requestId,
      at: r.at,
    })),
    nextCursor: hasMore && last ? String(last._id) : null,
  };
}

export async function syncAuditIndexes(): Promise<void> {
  await connectDb();
  await getAuditLogModel().syncIndexes();
}
