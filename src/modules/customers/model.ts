import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { tenantPlugin } from "@/platform/tenantPlugin";

const customerSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true, index: true },
    phone: { type: String, required: true }, // E.164 "+91XXXXXXXXXX"
    name: { type: String, required: true, trim: true, maxlength: 100 },
    authUserId: { type: String, default: null },
    lastPaidAt: { type: Date, default: null },
    lastStampedAt: { type: Date, default: null },
    redeemCode: { type: String, required: true, minlength: 6, maxlength: 6 },
    paidCount: { type: Number, required: true, default: 0, min: 0 },
    spendPaise: { type: Number, required: true, default: 0, min: 0 },
  },
  { collection: "customers", timestamps: true },
);

customerSchema.plugin(tenantPlugin);
customerSchema.index({ restaurantId: 1, phone: 1 }, { unique: true });
customerSchema.index({ restaurantId: 1, lastPaidAt: -1, _id: 1 });

export type CustomerDoc = InferSchemaType<typeof customerSchema>;

export function getCustomerModel(): Model<CustomerDoc> {
  const existing = mongoose.models.Customer as Model<CustomerDoc> | undefined;
  return existing ?? mongoose.model<CustomerDoc>("Customer", customerSchema);
}
