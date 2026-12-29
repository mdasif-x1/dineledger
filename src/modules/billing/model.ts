import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { tenantPlugin } from "@/platform/tenantPlugin";

const billItemSchema = new Schema(
  {
    itemId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    unitPaise: { type: Number, required: true, min: 1 },
    qty: { type: Number, required: true, min: 1, max: 99 },
  },
  { _id: false },
);

const billSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    number: { type: Number, required: true, min: 1 },
    tableLabel: { type: String, trim: true, maxlength: 40, default: null },
    status: {
      type: String,
      enum: ["open", "paid", "voided"],
      required: true,
      default: "open",
    },
    items: { type: [billItemSchema], required: true },
    subtotalPaise: { type: Number, required: true, min: 1 },
    discountPaise: { type: Number, required: true, default: 0, min: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    customerId: { type: Schema.Types.ObjectId, default: null },
    rewardId: { type: Schema.Types.ObjectId, default: null },
    stampEnrollmentId: { type: Schema.Types.ObjectId, default: null },
    businessDate: { type: String, default: null }, // YYYY-MM-DD Asia/Kolkata
    paidAt: { type: Date, default: null },
    createdBy: { type: String, required: true },
    voidReason: { type: String, trim: true, maxlength: 300, default: null },
    voidedAt: { type: Date, default: null },
    voidedBy: { type: String, default: null },
    version: { type: Number, required: true, default: 1, min: 1 },
  },
  { collection: "bills", timestamps: true },
);

billSchema.plugin(tenantPlugin);
billSchema.index({ restaurantId: 1, number: 1 }, { unique: true });
billSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });
billSchema.index({ restaurantId: 1, businessDate: 1, status: 1 });
billSchema.index({ restaurantId: 1, customerId: 1, paidAt: -1 });
billSchema.index({ restaurantId: 1, paidAt: -1 });

const counterSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    value: { type: Number, required: true, default: 0 },
  },
  { collection: "counters", versionKey: false },
);

counterSchema.plugin(tenantPlugin);
counterSchema.index({ restaurantId: 1, name: 1 }, { unique: true });

export type BillDoc = InferSchemaType<typeof billSchema>;
export type CounterDoc = InferSchemaType<typeof counterSchema>;

export function getBillModel(): Model<BillDoc> {
  const existing = mongoose.models.Bill as Model<BillDoc> | undefined;
  return existing ?? mongoose.model<BillDoc>("Bill", billSchema);
}

export function getCounterModel(): Model<CounterDoc> {
  const existing = mongoose.models.Counter as Model<CounterDoc> | undefined;
  return existing ?? mongoose.model<CounterDoc>("Counter", counterSchema);
}
