import mongoose from "mongoose";
import { connectDb } from "@/platform/db";
import {
  getOrderModel,
  getTableModel,
  getTableSessionModel,
  type OrderDoc,
  type OrderStatus,
  type TableDoc,
  type TableSessionDoc,
} from "./model";

export interface TableRecord {
  id: string;
  restaurantId: string;
  label: string;
  active: boolean;
  createdAt: Date;
}

export interface TableSessionRecord {
  id: string;
  restaurantId: string;
  tableId: string;
  deviceHash: string;
  active: boolean;
  expiresAt: Date;
  closedAt: Date | null;
}

export interface OrderLineRecord {
  itemId: string;
  name: string;
  unitPaise: number;
  qty: number;
}

export interface OrderRecord {
  id: string;
  restaurantId: string;
  tableId: string;
  tableLabel: string;
  sessionId: string;
  items: OrderLineRecord[];
  subtotalPaise: number;
  customerPhone: string | null;
  note: string;
  status: OrderStatus;
  prepMinutes: number | null;
  billId: string | null;
  flags: string[];
  createdAt: Date;
  updatedAt: Date;
}

type LeanTable = TableDoc & { _id: mongoose.Types.ObjectId };
type LeanSession = TableSessionDoc & { _id: mongoose.Types.ObjectId };
type LeanOrder = OrderDoc & { _id: mongoose.Types.ObjectId };

function toTable(doc: LeanTable): TableRecord {
  return {
    id: String(doc._id),
    restaurantId: String(doc.restaurantId),
    label: doc.label,
    active: doc.active,
    createdAt: doc.createdAt ?? new Date(),
  };
}

function toSession(doc: LeanSession): TableSessionRecord {
  return {
    id: String(doc._id),
    restaurantId: String(doc.restaurantId),
    tableId: String(doc.tableId),
    deviceHash: doc.deviceHash,
    active: doc.active,
    expiresAt: doc.expiresAt,
    closedAt: doc.closedAt ?? null,
  };
}

function toOrder(doc: LeanOrder): OrderRecord {
  return {
    id: String(doc._id),
    restaurantId: String(doc.restaurantId),
    tableId: String(doc.tableId),
    tableLabel: doc.tableLabel,
    sessionId: String(doc.sessionId),
    items: (doc.items ?? []).map((i) => ({
      itemId: String(i.itemId),
      name: i.name,
      unitPaise: i.unitPaise,
      qty: i.qty,
    })),
    subtotalPaise: doc.subtotalPaise,
    customerPhone: doc.customerPhone ?? null,
    note: doc.note ?? "",
    status: doc.status,
    prepMinutes: doc.prepMinutes ?? null,
    billId: doc.billId ? String(doc.billId) : null,
    flags: [...(doc.flags ?? [])],
    createdAt: doc.createdAt ?? new Date(),
    updatedAt: doc.updatedAt ?? new Date(),
  };
}

export async function insertTable(params: {
  restaurantId: string;
  label: string;
  qrTokenHash: string;
}): Promise<TableRecord> {
  await connectDb();
  const created = await getTableModel().create({
    restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    label: params.label,
    qrTokenHash: params.qrTokenHash,
    active: true,
  });
  return toTable(created.toObject() as LeanTable);
}

export async function listTables(restaurantId: string): Promise<TableRecord[]> {
  await connectDb();
  const rows = await getTableModel()
    .find({ restaurantId: new mongoose.Types.ObjectId(restaurantId) })
    .sort({ label: 1 })
    .lean<LeanTable[]>();
  return rows.map(toTable);
}

export async function findTableById(
  restaurantId: string,
  tableId: string,
  session?: mongoose.ClientSession,
): Promise<TableRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(tableId)) return null;
  await connectDb();
  const doc = await getTableModel()
    .findOne(
      {
        _id: new mongoose.Types.ObjectId(tableId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanTable | null>();
  return doc ? toTable(doc) : null;
}

export async function findActiveTableByTokenHash(
  restaurantId: string,
  qrTokenHash: string,
): Promise<TableRecord | null> {
  await connectDb();
  const doc = await getTableModel()
    .findOne({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      qrTokenHash,
      active: true,
    })
    .lean<LeanTable | null>();
  return doc ? toTable(doc) : null;
}

export async function updateTableDoc(
  restaurantId: string,
  tableId: string,
  updates: { label?: string; active?: boolean; qrTokenHash?: string },
): Promise<TableRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(tableId)) return null;
  await connectDb();
  const doc = await getTableModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(tableId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      { $set: updates },
      { returnDocument: "after" },
    )
    .lean<LeanTable | null>();
  return doc ? toTable(doc) : null;
}

export async function insertTableSession(params: {
  restaurantId: string;
  tableId: string;
  secretHash: string;
  deviceHash: string;
  expiresAt: Date;
}): Promise<TableSessionRecord> {
  await connectDb();
  const created = await getTableSessionModel().create({
    restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    tableId: new mongoose.Types.ObjectId(params.tableId),
    secretHash: params.secretHash,
    deviceHash: params.deviceHash,
    active: true,
    expiresAt: params.expiresAt,
    closedAt: null,
  });
  return toSession(created.toObject() as LeanSession);
}

export async function findActiveSessionBySecretHash(
  restaurantId: string,
  secretHash: string,
  now: Date,
  session?: mongoose.ClientSession,
): Promise<TableSessionRecord | null> {
  await connectDb();
  const doc = await getTableSessionModel()
    .findOne(
      {
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        secretHash,
        active: true,
        expiresAt: { $gt: now },
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanSession | null>();
  return doc ? toSession(doc) : null;
}

export async function countDistinctActiveDevicesOnTable(
  restaurantId: string,
  tableId: string,
  excludeDeviceHash: string,
  now: Date,
  session?: mongoose.ClientSession,
): Promise<number> {
  await connectDb();
  return getTableSessionModel().countDocuments(
    {
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      tableId: new mongoose.Types.ObjectId(tableId),
      active: true,
      expiresAt: { $gt: now },
      deviceHash: { $ne: excludeDeviceHash },
    },
    session ? { session } : undefined,
  );
}

export async function countActiveTableOrdersInWindow(
  restaurantId: string,
  tableId: string,
  since: Date,
  session?: mongoose.ClientSession,
): Promise<number> {
  await connectDb();
  return getOrderModel().countDocuments(
    {
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      tableId: new mongoose.Types.ObjectId(tableId),
      status: { $in: ["new", "accepted", "served"] },
      createdAt: { $gte: since },
    },
    session ? { session } : undefined,
  );
}

export async function insertOrder(
  params: {
    restaurantId: string;
    tableId: string;
    tableLabel: string;
    sessionId: string;
    items: OrderLineRecord[];
    subtotalPaise: number;
    customerPhone: string | null;
    note: string;
    flags: string[];
  },
  session: mongoose.ClientSession,
): Promise<OrderRecord> {
  await connectDb();
  const [created] = await getOrderModel().create(
    [
      {
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        tableId: new mongoose.Types.ObjectId(params.tableId),
        tableLabel: params.tableLabel,
        sessionId: new mongoose.Types.ObjectId(params.sessionId),
        items: params.items.map((i) => ({
          itemId: new mongoose.Types.ObjectId(i.itemId),
          name: i.name,
          unitPaise: i.unitPaise,
          qty: i.qty,
        })),
        subtotalPaise: params.subtotalPaise,
        customerPhone: params.customerPhone,
        note: params.note,
        status: "new",
        prepMinutes: null,
        billId: null,
        flags: params.flags,
      },
    ],
    { session },
  );
  if (!created) throw new Error("Failed to insert order");
  return toOrder(created.toObject() as LeanOrder);
}

export async function listOrdersForSession(
  restaurantId: string,
  sessionId: string,
): Promise<OrderRecord[]> {
  await connectDb();
  const rows = await getOrderModel()
    .find({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      sessionId: new mongoose.Types.ObjectId(sessionId),
    })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean<LeanOrder[]>();
  return rows.map(toOrder);
}

export async function listOrdersForStaff(
  restaurantId: string,
  options: { status: string; since?: Date; limit: number },
): Promise<OrderRecord[]> {
  await connectDb();
  const filter: Record<string, unknown> = {
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  };
  if (options.status === "active") {
    filter.status = { $in: ["new", "accepted", "served"] };
  } else if (options.status !== "all") {
    filter.status = options.status;
  }
  if (options.since) {
    filter.updatedAt = { $gte: options.since };
  }
  const rows = await getOrderModel()
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(options.limit)
    .lean<LeanOrder[]>();
  return rows.map(toOrder);
}

export async function findOrderById(
  restaurantId: string,
  orderId: string,
  session?: mongoose.ClientSession,
): Promise<OrderRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(orderId)) return null;
  await connectDb();
  const doc = await getOrderModel()
    .findOne(
      {
        _id: new mongoose.Types.ObjectId(orderId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanOrder | null>();
  return doc ? toOrder(doc) : null;
}

export async function cancelNewOrderForSessionAtomic(
  restaurantId: string,
  orderId: string,
  sessionId: string,
): Promise<OrderRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(orderId)) return null;
  await connectDb();
  const doc = await getOrderModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(orderId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        sessionId: new mongoose.Types.ObjectId(sessionId),
        status: "new",
      },
      { $set: { status: "cancelled" } },
      { returnDocument: "after" },
    )
    .lean<LeanOrder | null>();
  return doc ? toOrder(doc) : null;
}

export async function transitionOrderStatusAtomic(
  params: {
    restaurantId: string;
    orderId: string;
    allowedFrom: readonly OrderStatus[];
    nextStatus?: OrderStatus;
    prepMinutes?: number;
    billId?: string;
  },
  session?: mongoose.ClientSession,
): Promise<OrderRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(params.orderId)) return null;
  await connectDb();
  const update: Record<string, unknown> = {};
  if (params.nextStatus) update.status = params.nextStatus;
  if (params.prepMinutes !== undefined) update.prepMinutes = params.prepMinutes;
  if (params.billId !== undefined) update.billId = new mongoose.Types.ObjectId(params.billId);

  const doc = await getOrderModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(params.orderId),
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        status: { $in: params.allowedFrom },
      },
      { $set: update },
      { returnDocument: "after", ...(session ? { session } : {}) },
    )
    .lean<LeanOrder | null>();
  return doc ? toOrder(doc) : null;
}

export async function closeTableSessionsAndMarkOrdersPaidInTx(
  params: {
    restaurantId: string;
    billId: string;
    tableLabel: string | null;
    now: Date;
  },
  session: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  const rid = new mongoose.Types.ObjectId(params.restaurantId);
  const billOid = new mongoose.Types.ObjectId(params.billId);

  // 1. Collect tableIds referenced by orders attached to this bill OR matching tableLabel.
  const linkedOrders = await getOrderModel()
    .find({ restaurantId: rid, billId: billOid }, { tableId: 1 }, { session })
    .lean<Array<{ tableId: mongoose.Types.ObjectId }>>();
  const tableIdSet = new Set(linkedOrders.map((o) => String(o.tableId)));

  if (params.tableLabel) {
    const matchedTables = await getTableModel()
      .find({ restaurantId: rid, label: params.tableLabel }, { _id: 1 }, { session })
      .lean<Array<{ _id: mongoose.Types.ObjectId }>>();
    for (const t of matchedTables) {
      tableIdSet.add(String(t._id));
    }
  }

  // 2. Mark accepted/served orders on this bill as Paid (TRD §9).
  await getOrderModel().updateMany(
    {
      restaurantId: rid,
      billId: billOid,
      status: { $in: ["accepted", "served"] },
    },
    { $set: { status: "paid" } },
    { session },
  );

  // 3. Close all active sessions for that table (PRD §5 & TRD §8).
  if (tableIdSet.size > 0) {
    const tableOids = [...tableIdSet].map((id) => new mongoose.Types.ObjectId(id));
    await getTableSessionModel().updateMany(
      { restaurantId: rid, tableId: { $in: tableOids }, active: true },
      { $set: { active: false, closedAt: params.now } },
      { session },
    );
  }
}

export async function syncOrderingIndexes(): Promise<void> {
  await connectDb();
  await Promise.all([
    getTableModel().syncIndexes(),
    getTableSessionModel().syncIndexes(),
    getOrderModel().syncIndexes(),
  ]);
}
