import mongoose from "mongoose";
import { connectDb } from "@/platform/db";
import { getBillModel, getCounterModel, type BillDoc } from "./model";

export interface BillLineItem {
  itemId: string;
  name: string;
  unitPaise: number;
  qty: number;
}

export interface BillRecord {
  id: string;
  restaurantId: string;
  number: number;
  tableLabel: string | null;
  status: "open" | "paid" | "voided";
  items: BillLineItem[];
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  customerId: string | null;
  rewardId: string | null;
  stampEnrollmentId: string | null;
  businessDate: string | null;
  paidAt: Date | null;
  createdBy: string;
  voidReason: string | null;
  voidedAt: Date | null;
  voidedBy: string | null;
  version: number;
  createdAt: Date;
}

type LeanBill = BillDoc & { _id: mongoose.Types.ObjectId; createdAt?: Date };

function toBillRecord(doc: LeanBill): BillRecord {
  return {
    id: String(doc._id),
    restaurantId: String(doc.restaurantId),
    number: doc.number,
    tableLabel: doc.tableLabel ?? null,
    status: doc.status,
    items: (doc.items ?? []).map((i) => ({
      itemId: String(i.itemId),
      name: i.name,
      unitPaise: i.unitPaise,
      qty: i.qty,
    })),
    subtotalPaise: doc.subtotalPaise,
    discountPaise: doc.discountPaise,
    totalPaise: doc.totalPaise,
    customerId: doc.customerId ? String(doc.customerId) : null,
    rewardId: doc.rewardId ? String(doc.rewardId) : null,
    stampEnrollmentId: doc.stampEnrollmentId ? String(doc.stampEnrollmentId) : null,
    businessDate: doc.businessDate ?? null,
    paidAt: doc.paidAt ?? null,
    createdBy: doc.createdBy,
    voidReason: doc.voidReason ?? null,
    voidedAt: doc.voidedAt ?? null,
    voidedBy: doc.voidedBy ?? null,
    version: doc.version,
    createdAt: doc.createdAt ?? new Date(),
  };
}

export async function nextBillNumber(
  restaurantId: string,
  session: mongoose.ClientSession,
): Promise<number> {
  await connectDb();
  const doc = await getCounterModel()
    .findOneAndUpdate(
      { restaurantId: new mongoose.Types.ObjectId(restaurantId), name: "billNumber" },
      { $inc: { value: 1 } },
      { upsert: true, returnDocument: "after", session },
    )
    .lean<{ value: number }>();
  return doc.value;
}

export async function insertOpenBill(
  params: {
    restaurantId: string;
    number: number;
    tableLabel: string | null;
    items: BillLineItem[];
    subtotalPaise: number;
    createdBy: string;
  },
  session: mongoose.ClientSession,
): Promise<BillRecord> {
  await connectDb();
  const [created] = await getBillModel().create(
    [
      {
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        number: params.number,
        tableLabel: params.tableLabel,
        status: "open",
        items: params.items.map((i) => ({
          itemId: new mongoose.Types.ObjectId(i.itemId),
          name: i.name,
          unitPaise: i.unitPaise,
          qty: i.qty,
        })),
        subtotalPaise: params.subtotalPaise,
        discountPaise: 0,
        totalPaise: params.subtotalPaise,
        createdBy: params.createdBy,
        version: 1,
      },
    ],
    { session },
  );
  if (!created) throw new Error("Failed to create bill");
  return toBillRecord(created.toObject() as LeanBill);
}

export async function findBillById(
  restaurantId: string,
  billId: string,
  session?: mongoose.ClientSession,
): Promise<BillRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(billId)) return null;
  await connectDb();
  const doc = await getBillModel()
    .findOne(
      {
        _id: new mongoose.Types.ObjectId(billId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanBill | null>();
  return doc ? toBillRecord(doc) : null;
}

export async function updateOpenBill(
  params: {
    restaurantId: string;
    billId: string;
    expectedVersion: number;
    items: BillLineItem[];
    subtotalPaise: number;
    tableLabel: string | null;
  },
  session: mongoose.ClientSession,
): Promise<BillRecord | null> {
  await connectDb();
  const doc = await getBillModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(params.billId),
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        status: "open",
        version: params.expectedVersion,
      },
      {
        $set: {
          items: params.items.map((i) => ({
            itemId: new mongoose.Types.ObjectId(i.itemId),
            name: i.name,
            unitPaise: i.unitPaise,
            qty: i.qty,
          })),
          subtotalPaise: params.subtotalPaise,
          totalPaise: params.subtotalPaise,
          tableLabel: params.tableLabel,
        },
        $inc: { version: 1 },
      },
      { returnDocument: "after", session },
    )
    .lean<LeanBill | null>();
  return doc ? toBillRecord(doc) : null;
}

export async function markBillPaidAtomic(
  params: {
    restaurantId: string;
    billId: string;
    expectedVersion: number;
    subtotalPaise: number;
    discountPaise: number;
    totalPaise: number;
    customerId: string | null;
    rewardId: string | null;
    stampEnrollmentId: string | null;
    businessDate: string;
    paidAt: Date;
  },
  session: mongoose.ClientSession,
): Promise<BillRecord | null> {
  await connectDb();
  const doc = await getBillModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(params.billId),
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        status: "open",
        version: params.expectedVersion,
      },
      {
        $set: {
          status: "paid",
          subtotalPaise: params.subtotalPaise,
          discountPaise: params.discountPaise,
          totalPaise: params.totalPaise,
          customerId: params.customerId ? new mongoose.Types.ObjectId(params.customerId) : null,
          rewardId: params.rewardId ? new mongoose.Types.ObjectId(params.rewardId) : null,
          stampEnrollmentId: params.stampEnrollmentId
            ? new mongoose.Types.ObjectId(params.stampEnrollmentId)
            : null,
          businessDate: params.businessDate,
          paidAt: params.paidAt,
        },
        $inc: { version: 1 },
      },
      { returnDocument: "after", session },
    )
    .lean<LeanBill | null>();
  return doc ? toBillRecord(doc) : null;
}

export async function attachCustomerToPaidBillAtomic(
  params: {
    restaurantId: string;
    billId: string;
    customerId: string;
    stampEnrollmentId: string | null;
  },
  session: mongoose.ClientSession,
): Promise<BillRecord | null> {
  await connectDb();
  const doc = await getBillModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(params.billId),
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        status: "paid",
        customerId: null,
      },
      {
        $set: {
          customerId: new mongoose.Types.ObjectId(params.customerId),
          stampEnrollmentId: params.stampEnrollmentId
            ? new mongoose.Types.ObjectId(params.stampEnrollmentId)
            : null,
        },
        $inc: { version: 1 },
      },
      { returnDocument: "after", session },
    )
    .lean<LeanBill | null>();
  return doc ? toBillRecord(doc) : null;
}

export async function findOpenBillByTableLabel(
  restaurantId: string,
  tableLabel: string,
  session?: mongoose.ClientSession,
): Promise<BillRecord | null> {
  await connectDb();
  const doc = await getBillModel()
    .findOne(
      {
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        status: "open",
        tableLabel,
      },
      null,
      { sort: { _id: -1 }, ...(session ? { session } : {}) },
    )
    .lean<LeanBill | null>();
  return doc ? toBillRecord(doc) : null;
}

export async function markBillVoidedAtomic(
  params: {
    restaurantId: string;
    billId: string;
    reason: string;
    voidedAt: Date;
    voidedBy: string;
  },
  session: mongoose.ClientSession,
): Promise<BillRecord | null> {
  await connectDb();
  const doc = await getBillModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(params.billId),
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        status: "paid",
      },
      {
        $set: {
          status: "voided",
          voidReason: params.reason,
          voidedAt: params.voidedAt,
          voidedBy: params.voidedBy,
        },
        $inc: { version: 1 },
      },
      { returnDocument: "after", session },
    )
    .lean<LeanBill | null>();
  return doc ? toBillRecord(doc) : null;
}

export async function recomputeCustomerCountersFromBills(
  restaurantId: string,
  customerId: string,
  session: mongoose.ClientSession,
): Promise<{
  paidCount: number;
  spendPaise: number;
  lastPaidAt: Date | null;
  lastStampedAt: Date | null;
}> {
  await connectDb();
  const remaining = await getBillModel()
    .find(
      {
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        customerId: new mongoose.Types.ObjectId(customerId),
        status: "paid",
      },
      { totalPaise: 1, paidAt: 1, stampEnrollmentId: 1 },
      { session },
    )
    .lean<{ totalPaise: number; paidAt: Date | null; stampEnrollmentId: mongoose.Types.ObjectId | null }[]>();

  let paidCount = 0;
  let spendPaise = 0;
  let lastPaidAt: Date | null = null;
  let lastStampedAt: Date | null = null;

  for (const b of remaining) {
    paidCount += 1;
    spendPaise += b.totalPaise;
    if (b.paidAt && (!lastPaidAt || b.paidAt.getTime() > lastPaidAt.getTime())) {
      lastPaidAt = b.paidAt;
    }
    if (
      b.stampEnrollmentId &&
      b.paidAt &&
      (!lastStampedAt || b.paidAt.getTime() > lastStampedAt.getTime())
    ) {
      lastStampedAt = b.paidAt;
    }
  }
  return { paidCount, spendPaise, lastPaidAt, lastStampedAt };
}

export async function listBillsPaginated(
  restaurantId: string,
  options: { status: "open" | "paid" | "voided"; cursor?: string; limit?: number },
): Promise<{ items: BillRecord[]; nextCursor: string | null }> {
  await connectDb();
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
  const filter: Record<string, unknown> = {
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
    status: options.status,
  };
  if (options.cursor && mongoose.Types.ObjectId.isValid(options.cursor)) {
    filter._id = { $lt: new mongoose.Types.ObjectId(options.cursor) };
  }

  const rows = await getBillModel()
    .find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean<LeanBill[]>();

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items.at(-1);
  return {
    items: items.map(toBillRecord),
    nextCursor: hasMore && last ? String(last._id) : null,
  };
}

export async function listPaidBillsForCustomer(
  restaurantId: string,
  customerId: string,
  options: { cursor?: string; limit?: number } = {},
): Promise<{ items: BillRecord[]; nextCursor: string | null }> {
  await connectDb();
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
  const filter: Record<string, unknown> = {
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
    customerId: new mongoose.Types.ObjectId(customerId),
    status: "paid",
  };
  if (options.cursor && mongoose.Types.ObjectId.isValid(options.cursor)) {
    filter._id = { $lt: new mongoose.Types.ObjectId(options.cursor) };
  }
  const rows = await getBillModel()
    .find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean<LeanBill[]>();

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items.at(-1);
  return {
    items: items.map(toBillRecord),
    nextCursor: hasMore && last ? String(last._id) : null,
  };
}

export async function listPaidBillsByBusinessDateRange(
  restaurantId: string,
  fromDate: string,
  toDate: string,
): Promise<BillRecord[]> {
  await connectDb();
  const rows = await getBillModel()
    .find({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      status: "paid",
      businessDate: { $gte: fromDate, $lte: toDate },
    })
    .sort({ paidAt: -1 })
    .lean<LeanBill[]>();
  return rows.map(toBillRecord);
}

export async function listAllPaidBillsForCustomer(
  restaurantId: string,
  customerId: string,
): Promise<BillRecord[]> {
  await connectDb();
  const rows = await getBillModel()
    .find({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      customerId: new mongoose.Types.ObjectId(customerId),
      status: "paid",
    })
    .sort({ paidAt: -1 })
    .lean<LeanBill[]>();
  return rows.map(toBillRecord);
}

export async function aggregatePaidBillsTotal(
  restaurantId: string,
  fromDate: string,
  toDate: string,
): Promise<{ billsCount: number; withPhoneCount: number; subtotalPaise: number; discountPaise: number; totalPaise: number }> {
  await connectDb();
  const rows = await getBillModel().aggregate<{
    billsCount: number;
    withPhoneCount: number;
    subtotalPaise: number;
    discountPaise: number;
    totalPaise: number;
  }>([
    {
      $match: {
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        status: "paid",
        businessDate: { $gte: fromDate, $lte: toDate },
      },
    },
    {
      $group: {
        _id: null,
        billsCount: { $sum: 1 },
        withPhoneCount: { $sum: { $cond: [{ $ne: ["$customerId", null] }, 1, 0] } },
        subtotalPaise: { $sum: "$subtotalPaise" },
        discountPaise: { $sum: "$discountPaise" },
        totalPaise: { $sum: "$totalPaise" },
      },
    },
  ]);
  const r = rows[0];
  return r
    ? {
        billsCount: r.billsCount,
        withPhoneCount: r.withPhoneCount,
        subtotalPaise: r.subtotalPaise,
        discountPaise: r.discountPaise,
        totalPaise: r.totalPaise,
      }
    : { billsCount: 0, withPhoneCount: 0, subtotalPaise: 0, discountPaise: 0, totalPaise: 0 };
}

export async function syncBillingIndexes(): Promise<void> {
  await connectDb();
  await Promise.all([getBillModel().syncIndexes(), getCounterModel().syncIndexes()]);
}
