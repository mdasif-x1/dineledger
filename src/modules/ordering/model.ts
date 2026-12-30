import mongoose, { Schema, type Model } from "mongoose";
import { tenantPlugin } from "@/platform/tenantPlugin";

export interface TableDoc {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  label: string;
  qrTokenHash: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const tableSchema = new Schema<TableDoc>(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    label: { type: String, required: true, trim: true, maxlength: 40 },
    qrTokenHash: { type: String, required: true },
    active: { type: Boolean, required: true, default: true },
  },
  { timestamps: true, strict: "throw" },
);
tableSchema.plugin(tenantPlugin);
tableSchema.index({ restaurantId: 1, label: 1 }, { unique: true });
tableSchema.index({ qrTokenHash: 1 }, { unique: true });

export interface TableSessionDoc {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  secretHash: string;
  deviceHash: string;
  active: boolean;
  expiresAt: Date;
  closedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const tableSessionSchema = new Schema<TableSessionDoc>(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    tableId: { type: Schema.Types.ObjectId, required: true },
    secretHash: { type: String, required: true },
    deviceHash: { type: String, required: true },
    active: { type: Boolean, required: true, default: true },
    expiresAt: { type: Date, required: true },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true, strict: "throw" },
);
tableSessionSchema.plugin(tenantPlugin);
tableSessionSchema.index({ secretHash: 1 }, { unique: true });
tableSessionSchema.index({ restaurantId: 1, tableId: 1, active: 1 });
tableSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export interface OrderItemDoc {
  itemId: mongoose.Types.ObjectId;
  name: string;
  unitPaise: number;
  qty: number;
}

export type OrderStatus = "new" | "accepted" | "served" | "paid" | "cancelled";

export interface OrderDoc {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  tableLabel: string;
  sessionId: mongoose.Types.ObjectId;
  items: OrderItemDoc[];
  subtotalPaise: number;
  customerPhone?: string | null;
  note?: string;
  status: OrderStatus;
  prepMinutes?: number | null;
  billId?: mongoose.Types.ObjectId | null;
  flags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<OrderItemDoc>(
  {
    itemId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    unitPaise: { type: Number, required: true, min: 1 },
    qty: { type: Number, required: true, min: 1, max: 99 },
  },
  { _id: false, strict: "throw" },
);

const orderSchema = new Schema<OrderDoc>(
  {
    restaurantId: { type: Schema.Types.ObjectId, required: true },
    tableId: { type: Schema.Types.ObjectId, required: true },
    tableLabel: { type: String, required: true, trim: true, maxlength: 40 },
    sessionId: { type: Schema.Types.ObjectId, required: true },
    items: { type: [orderItemSchema], required: true },
    subtotalPaise: { type: Number, required: true, min: 1 },
    customerPhone: { type: String, default: null },
    note: { type: String, default: "", maxlength: 200 },
    status: {
      type: String,
      enum: ["new", "accepted", "served", "paid", "cancelled"],
      required: true,
      default: "new",
    },
    prepMinutes: { type: Number, default: null, min: 1, max: 180 },
    billId: { type: Schema.Types.ObjectId, default: null },
    flags: { type: [String], required: true, default: [] },
  },
  { timestamps: true, strict: "throw" },
);
orderSchema.plugin(tenantPlugin);
orderSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });
orderSchema.index({ restaurantId: 1, sessionId: 1, createdAt: -1 });
orderSchema.index({ restaurantId: 1, billId: 1 });

export function getTableModel(): Model<TableDoc> {
  return (
    (mongoose.models.Table as Model<TableDoc> | undefined) ??
    mongoose.model<TableDoc>("Table", tableSchema, "tables")
  );
}

export function getTableSessionModel(): Model<TableSessionDoc> {
  return (
    (mongoose.models.TableSession as Model<TableSessionDoc> | undefined) ??
    mongoose.model<TableSessionDoc>("TableSession", tableSessionSchema, "tableSessions")
  );
}

export function getOrderModel(): Model<OrderDoc> {
  return (
    (mongoose.models.Order as Model<OrderDoc> | undefined) ??
    mongoose.model<OrderDoc>("Order", orderSchema, "orders")
  );
}
