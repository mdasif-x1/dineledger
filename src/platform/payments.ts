import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { connectDb } from "./db";

// Platform-only billing & audit collections (TRD §7 & §11).
// Exempt from tenantPlugin because only the platform admin module reads/writes them.

const paymentSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true, index: true },
    amountPaise: { type: Number, required: true, min: 1 },
    utr: { type: String, required: true, trim: true, uppercase: true, maxlength: 64 },
    paidOn: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    recordedBy: { type: String, required: true },
  },
  { collection: "payments", timestamps: true, versionKey: false },
);
paymentSchema.index({ utr: 1 }, { unique: true });
paymentSchema.index({ restaurantId: 1, paidOn: -1 });

export type PaymentDoc = InferSchemaType<typeof paymentSchema>;

export function getPaymentModel(): Model<PaymentDoc> {
  const existing = mongoose.models.Payment as Model<PaymentDoc> | undefined;
  return existing ?? mongoose.model<PaymentDoc>("Payment", paymentSchema);
}

const platformAuditSchema = new Schema(
  {
    actorId: { type: String, required: true },
    action: { type: String, required: true },
    restaurantId: { type: Schema.Types.ObjectId, default: null },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    requestId: { type: String, required: true },
    at: { type: Date, required: true, default: () => new Date() },
  },
  { collection: "platformAuditLogs", versionKey: false },
);
platformAuditSchema.index({ at: -1 });
platformAuditSchema.index({ restaurantId: 1, at: -1 });

export type PlatformAuditDoc = InferSchemaType<typeof platformAuditSchema>;

export function getPlatformAuditModel(): Model<PlatformAuditDoc> {
  const existing = mongoose.models.PlatformAudit as Model<PlatformAuditDoc> | undefined;
  return existing ?? mongoose.model<PlatformAuditDoc>("PlatformAudit", platformAuditSchema);
}

export async function writePlatformAudit(
  entry: {
    actorId: string;
    action: string;
    restaurantId?: string | null;
    before?: unknown;
    after?: unknown;
    requestId: string;
    at?: Date;
  },
  session?: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  await getPlatformAuditModel().create(
    [
      {
        actorId: entry.actorId,
        action: entry.action,
        restaurantId: entry.restaurantId ? new mongoose.Types.ObjectId(entry.restaurantId) : null,
        before: entry.before ?? null,
        after: entry.after ?? null,
        requestId: entry.requestId,
        at: entry.at ?? new Date(),
      },
    ],
    session ? { session } : undefined,
  );
}

export async function syncPlatformIndexes(): Promise<void> {
  await connectDb();
  await Promise.all([getPaymentModel().syncIndexes(), getPlatformAuditModel().syncIndexes()]);
}
