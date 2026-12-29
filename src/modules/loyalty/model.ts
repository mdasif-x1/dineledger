import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { tenantPlugin } from "@/platform/tenantPlugin";

const campaignSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    version: { type: Number, required: true, min: 1 },
    visitsRequired: { type: Number, required: true, min: 2, max: 30 },
    cycleDays: { type: Number, required: true, min: 1, max: 365 },
    rateBps: { type: Number, required: true, min: 0, max: 2000 },
    capPaise: { type: Number, required: true, min: 0 },
    floorPaise: { type: Number, required: true, min: 0 },
    rewardValidDays: { type: Number, required: true, min: 1, max: 365 },
    minBillPaise: { type: Number, required: true, min: 0 },
    minRedeemMultiplier: { type: Number, required: true, min: 1, max: 10 },
    active: { type: Boolean, required: true, default: true },
  },
  { collection: "campaigns", timestamps: true },
);

campaignSchema.plugin(tenantPlugin);
campaignSchema.index(
  { restaurantId: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
campaignSchema.index({ restaurantId: 1, version: -1 });

const ruleSnapshotSchema = new Schema(
  {
    version: { type: Number, required: true },
    visitsRequired: { type: Number, required: true },
    cycleDays: { type: Number, required: true },
    rateBps: { type: Number, required: true },
    capPaise: { type: Number, required: true },
    floorPaise: { type: Number, required: true },
    rewardValidDays: { type: Number, required: true },
    minBillPaise: { type: Number, required: true },
    minRedeemMultiplier: { type: Number, required: true },
  },
  { _id: false },
);

const visitEntrySchema = new Schema(
  {
    billId: { type: Schema.Types.ObjectId, required: true },
    paidPaise: { type: Number, required: true, min: 0 },
    at: { type: Date, required: true },
  },
  { _id: false },
);

const enrollmentSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    customerId: { type: Schema.Types.ObjectId, required: true, index: true },
    rules: { type: ruleSnapshotSchema, required: true },
    startedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ["active", "completed", "expired"],
      required: true,
      default: "active",
    },
    visits: { type: [visitEntrySchema], default: [] },
    spendPaise: { type: Number, required: true, default: 0, min: 0 },
  },
  { collection: "enrollments", timestamps: true },
);

enrollmentSchema.plugin(tenantPlugin);
enrollmentSchema.index(
  { restaurantId: 1, customerId: 1 },
  { unique: true, partialFilterExpression: { status: "active" } },
);
enrollmentSchema.index({ restaurantId: 1, customerId: 1, startedAt: -1 });

const rewardSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    customerId: { type: Schema.Types.ObjectId, required: true, index: true },
    enrollmentId: { type: Schema.Types.ObjectId, required: true },
    amountPaise: { type: Number, required: true, min: 0 },
    minBillPaise: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["unlocked", "redeemed", "revoked"],
      required: true,
      default: "unlocked",
    },
    expiresAt: { type: Date, required: true },
    redeemedBillId: { type: Schema.Types.ObjectId, default: null },
  },
  { collection: "rewards", timestamps: true },
);

rewardSchema.plugin(tenantPlugin);
rewardSchema.index({ restaurantId: 1, enrollmentId: 1 }, { unique: true });
rewardSchema.index({ restaurantId: 1, customerId: 1, status: 1 });
rewardSchema.index({ restaurantId: 1, status: 1, expiresAt: 1 });

export type CampaignDoc = InferSchemaType<typeof campaignSchema>;
export type EnrollmentDoc = InferSchemaType<typeof enrollmentSchema>;
export type RewardDoc = InferSchemaType<typeof rewardSchema>;

export function getCampaignModel(): Model<CampaignDoc> {
  const existing = mongoose.models.Campaign as Model<CampaignDoc> | undefined;
  return existing ?? mongoose.model<CampaignDoc>("Campaign", campaignSchema);
}

export function getEnrollmentModel(): Model<EnrollmentDoc> {
  const existing = mongoose.models.Enrollment as Model<EnrollmentDoc> | undefined;
  return existing ?? mongoose.model<EnrollmentDoc>("Enrollment", enrollmentSchema);
}

export function getRewardModel(): Model<RewardDoc> {
  const existing = mongoose.models.Reward as Model<RewardDoc> | undefined;
  return existing ?? mongoose.model<RewardDoc>("Reward", rewardSchema);
}
