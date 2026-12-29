import mongoose from "mongoose";
import { generateRedeemCode } from "@/lib/secrets";
import { connectDb } from "@/platform/db";
import { getCustomerModel, type CustomerDoc } from "./model";

export interface CustomerRecord {
  id: string;
  restaurantId: string;
  phone: string;
  name: string;
  authUserId: string | null;
  lastPaidAt: Date | null;
  lastStampedAt: Date | null;
  redeemCode: string;
  paidCount: number;
  spendPaise: number;
}

type LeanCustomer = CustomerDoc & { _id: mongoose.Types.ObjectId };

function toRecord(doc: LeanCustomer): CustomerRecord {
  return {
    id: String(doc._id),
    restaurantId: String(doc.restaurantId),
    phone: doc.phone,
    name: doc.name,
    authUserId: doc.authUserId ?? null,
    lastPaidAt: doc.lastPaidAt ?? null,
    lastStampedAt: doc.lastStampedAt ?? null,
    redeemCode: doc.redeemCode,
    paidCount: doc.paidCount,
    spendPaise: doc.spendPaise,
  };
}

export async function findCustomerByPhone(
  restaurantId: string,
  phoneE164: string,
  session?: mongoose.ClientSession,
): Promise<CustomerRecord | null> {
  await connectDb();
  const doc = await getCustomerModel()
    .findOne(
      { restaurantId: new mongoose.Types.ObjectId(restaurantId), phone: phoneE164 },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanCustomer | null>();
  return doc ? toRecord(doc) : null;
}

export async function findCustomerById(
  restaurantId: string,
  customerId: string,
  session?: mongoose.ClientSession,
): Promise<CustomerRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(customerId)) return null;
  await connectDb();
  const doc = await getCustomerModel()
    .findOne(
      {
        _id: new mongoose.Types.ObjectId(customerId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanCustomer | null>();
  return doc ? toRecord(doc) : null;
}

export async function upsertCustomer(
  restaurantId: string,
  phoneE164: string,
  name: string,
  session?: mongoose.ClientSession,
): Promise<CustomerRecord> {
  await connectDb();
  const doc = await getCustomerModel()
    .findOneAndUpdate(
      { restaurantId: new mongoose.Types.ObjectId(restaurantId), phone: phoneE164 },
      {
        $setOnInsert: {
          restaurantId: new mongoose.Types.ObjectId(restaurantId),
          phone: phoneE164,
          name: name.trim() || "Guest",
          authUserId: null,
          lastPaidAt: null,
          lastStampedAt: null,
          redeemCode: generateRedeemCode(6),
          paidCount: 0,
          spendPaise: 0,
        },
      },
      { upsert: true, returnDocument: "after", ...(session ? { session } : {}) },
    )
    .lean<LeanCustomer>();

  return toRecord(doc);
}

export async function attachCustomerAuthUser(
  restaurantId: string,
  customerId: string,
  authUserId: string,
): Promise<void> {
  await connectDb();
  await getCustomerModel().updateOne(
    {
      _id: new mongoose.Types.ObjectId(customerId),
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
    },
    { $set: { authUserId } },
  );
}

export async function rotateCustomerRedeemCode(
  restaurantId: string,
  customerId: string,
  session?: mongoose.ClientSession,
): Promise<string> {
  await connectDb();
  const nextCode = generateRedeemCode(6);
  await getCustomerModel().updateOne(
    {
      _id: new mongoose.Types.ObjectId(customerId),
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
    },
    { $set: { redeemCode: nextCode } },
    session ? { session } : undefined,
  );
  return nextCode;
}

export async function recordCustomerPaidBill(
  params: {
    restaurantId: string;
    customerId: string;
    paidPaise: number;
    paidAt: Date;
    stamped: boolean;
  },
  session: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  const setFields: Record<string, Date> = { lastPaidAt: params.paidAt };
  if (params.stamped) {
    setFields.lastStampedAt = params.paidAt;
  }
  await getCustomerModel().updateOne(
    {
      _id: new mongoose.Types.ObjectId(params.customerId),
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    },
    {
      $inc: { paidCount: 1, spendPaise: params.paidPaise },
      $set: setFields,
    },
    { session },
  );
}

export async function applyCustomerVoidRecompute(
  params: {
    restaurantId: string;
    customerId: string;
    paidCount: number;
    spendPaise: number;
    lastPaidAt: Date | null;
    lastStampedAt: Date | null;
  },
  session: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  await getCustomerModel().updateOne(
    {
      _id: new mongoose.Types.ObjectId(params.customerId),
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    },
    {
      $set: {
        paidCount: Math.max(0, params.paidCount),
        spendPaise: Math.max(0, params.spendPaise),
        lastPaidAt: params.lastPaidAt,
        lastStampedAt: params.lastStampedAt,
      },
    },
    { session },
  );
}

export async function findCustomerByAuthUserId(
  restaurantId: string,
  authUserId: string,
): Promise<CustomerRecord | null> {
  await connectDb();
  const doc = await getCustomerModel()
    .findOne({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      authUserId,
    })
    .lean<LeanCustomer | null>();
  return doc ? toRecord(doc) : null;
}

export async function listCustomersPaginated(
  restaurantId: string,
  options: {
    search?: string;
    inactiveBefore?: Date;
    limit?: number;
    cursor?: string; // "<ts|null>_<id>"
  } = {},
): Promise<{ items: CustomerRecord[]; nextCursor: string | null }> {
  await connectDb();
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
  const filter: Record<string, unknown> = {
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  };

  if (options.search && options.search.trim().length > 0) {
    const escaped = options.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(escaped, "i");
    filter.$or = [{ name: rx }, { phone: rx }];
  }
  if (options.inactiveBefore) {
    const cutoffCond = {
      $or: [{ lastPaidAt: null }, { lastPaidAt: { $lte: options.inactiveBefore } }],
    };
    filter.$and = Array.isArray(filter.$and) ? [...filter.$and, cutoffCond] : [cutoffCond];
  }
  if (options.cursor && mongoose.Types.ObjectId.isValid(options.cursor)) {
    const cursorCond = { _id: { $lt: new mongoose.Types.ObjectId(options.cursor) } };
    filter.$and = Array.isArray(filter.$and) ? [...filter.$and, cursorCond] : [cursorCond];
  }

  const rows = await getCustomerModel()
    .find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean<LeanCustomer[]>();

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items.at(-1);
  return {
    items: items.map(toRecord),
    nextCursor: hasMore && last ? String(last._id) : null,
  };
}

export async function countCustomersStats(
  restaurantId: string,
  thirtyDaysAgo: Date,
): Promise<{ total: number; returning30d: number }> {
  await connectDb();
  const rid = new mongoose.Types.ObjectId(restaurantId);
  const [total, returning30d] = await Promise.all([
    getCustomerModel().countDocuments({ restaurantId: rid }),
    getCustomerModel().countDocuments({
      restaurantId: rid,
      paidCount: { $gte: 2 },
      lastPaidAt: { $gte: thirtyDaysAgo },
    }),
  ]);
  return { total, returning30d };
}

export async function syncCustomerIndexes(): Promise<void> {
  await connectDb();
  await getCustomerModel().syncIndexes();
}
