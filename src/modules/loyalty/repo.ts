import mongoose from "mongoose";
import { connectDb } from "@/platform/db";
import {
  getCampaignModel,
  getEnrollmentModel,
  getRewardModel,
  type CampaignDoc,
  type EnrollmentDoc,
  type RewardDoc,
} from "./model";

export interface CampaignRules {
  version: number;
  visitsRequired: number;
  cycleDays: number;
  rateBps: number;
  capPaise: number;
  floorPaise: number;
  rewardValidDays: number;
  minBillPaise: number;
  minRedeemMultiplier: number;
}

export interface CampaignRecord extends CampaignRules {
  id: string;
  restaurantId: string;
  active: boolean;
  createdAt: Date;
}

export interface VisitEntry {
  billId: string;
  paidPaise: number;
  at: Date;
}

export interface EnrollmentRecord {
  id: string;
  restaurantId: string;
  customerId: string;
  rules: CampaignRules;
  startedAt: Date;
  expiresAt: Date;
  status: "active" | "completed" | "expired";
  visits: VisitEntry[];
  spendPaise: number;
}

export interface RewardRecord {
  id: string;
  restaurantId: string;
  customerId: string;
  enrollmentId: string;
  amountPaise: number;
  minBillPaise: number;
  status: "unlocked" | "redeemed" | "revoked";
  expiresAt: Date;
  redeemedBillId: string | null;
  createdAt: Date;
}

type LeanCampaign = CampaignDoc & { _id: mongoose.Types.ObjectId; createdAt?: Date };
type LeanEnrollment = EnrollmentDoc & { _id: mongoose.Types.ObjectId };
type LeanReward = RewardDoc & { _id: mongoose.Types.ObjectId; createdAt?: Date };

function toCampaignRecord(doc: LeanCampaign): CampaignRecord {
  return {
    id: String(doc._id),
    restaurantId: String(doc.restaurantId),
    version: doc.version,
    visitsRequired: doc.visitsRequired,
    cycleDays: doc.cycleDays,
    rateBps: doc.rateBps,
    capPaise: doc.capPaise,
    floorPaise: doc.floorPaise,
    rewardValidDays: doc.rewardValidDays,
    minBillPaise: doc.minBillPaise,
    minRedeemMultiplier: doc.minRedeemMultiplier,
    active: doc.active,
    createdAt: doc.createdAt ?? new Date(),
  };
}

function toEnrollmentRecord(doc: LeanEnrollment): EnrollmentRecord {
  return {
    id: String(doc._id),
    restaurantId: String(doc.restaurantId),
    customerId: String(doc.customerId),
    rules: {
      version: doc.rules.version,
      visitsRequired: doc.rules.visitsRequired,
      cycleDays: doc.rules.cycleDays,
      rateBps: doc.rules.rateBps,
      capPaise: doc.rules.capPaise,
      floorPaise: doc.rules.floorPaise,
      rewardValidDays: doc.rules.rewardValidDays,
      minBillPaise: doc.rules.minBillPaise,
      minRedeemMultiplier: doc.rules.minRedeemMultiplier,
    },
    startedAt: doc.startedAt,
    expiresAt: doc.expiresAt,
    status: doc.status,
    visits: (doc.visits ?? []).map((v) => ({
      billId: String(v.billId),
      paidPaise: v.paidPaise,
      at: v.at,
    })),
    spendPaise: doc.spendPaise,
  };
}

function toRewardRecord(doc: LeanReward): RewardRecord {
  return {
    id: String(doc._id),
    restaurantId: String(doc.restaurantId),
    customerId: String(doc.customerId),
    enrollmentId: String(doc.enrollmentId),
    amountPaise: doc.amountPaise,
    minBillPaise: doc.minBillPaise,
    status: doc.status,
    expiresAt: doc.expiresAt,
    redeemedBillId: doc.redeemedBillId ? String(doc.redeemedBillId) : null,
    createdAt: doc.createdAt ?? new Date(),
  };
}

export async function findActiveCampaign(
  restaurantId: string,
  session?: mongoose.ClientSession,
): Promise<CampaignRecord | null> {
  await connectDb();
  const doc = await getCampaignModel()
    .findOne(
      { restaurantId: new mongoose.Types.ObjectId(restaurantId), active: true },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanCampaign | null>();
  return doc ? toCampaignRecord(doc) : null;
}

export async function findLatestCampaignVersion(
  restaurantId: string,
  session?: mongoose.ClientSession,
): Promise<number> {
  await connectDb();
  const doc = await getCampaignModel()
    .findOne(
      { restaurantId: new mongoose.Types.ObjectId(restaurantId) },
      { version: 1 },
      session ? { session } : undefined,
    )
    .sort({ version: -1 })
    .lean<{ version: number } | null>();
  return doc?.version ?? 0;
}

export async function deactivateActiveCampaign(
  restaurantId: string,
  session: mongoose.ClientSession,
): Promise<CampaignRecord | null> {
  await connectDb();
  const doc = await getCampaignModel()
    .findOneAndUpdate(
      { restaurantId: new mongoose.Types.ObjectId(restaurantId), active: true },
      { $set: { active: false } },
      { returnDocument: "before", session },
    )
    .lean<LeanCampaign | null>();
  return doc ? toCampaignRecord(doc) : null;
}

export async function insertCampaign(
  data: Omit<CampaignRecord, "id" | "createdAt">,
  session: mongoose.ClientSession,
): Promise<CampaignRecord> {
  await connectDb();
  const [created] = await getCampaignModel().create(
    [
      {
        restaurantId: new mongoose.Types.ObjectId(data.restaurantId),
        version: data.version,
        visitsRequired: data.visitsRequired,
        cycleDays: data.cycleDays,
        rateBps: data.rateBps,
        capPaise: data.capPaise,
        floorPaise: data.floorPaise,
        rewardValidDays: data.rewardValidDays,
        minBillPaise: data.minBillPaise,
        minRedeemMultiplier: data.minRedeemMultiplier,
        active: data.active,
      },
    ],
    { session },
  );
  if (!created) throw new Error("Failed to insert campaign");
  return toCampaignRecord(created.toObject() as LeanCampaign);
}

export async function findActiveEnrollment(
  restaurantId: string,
  customerId: string,
  session?: mongoose.ClientSession,
): Promise<EnrollmentRecord | null> {
  await connectDb();
  const doc = await getEnrollmentModel()
    .findOne(
      {
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        customerId: new mongoose.Types.ObjectId(customerId),
        status: "active",
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanEnrollment | null>();
  return doc ? toEnrollmentRecord(doc) : null;
}

export async function findEnrollmentById(
  restaurantId: string,
  enrollmentId: string,
  session?: mongoose.ClientSession,
): Promise<EnrollmentRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(enrollmentId)) return null;
  await connectDb();
  const doc = await getEnrollmentModel()
    .findOne(
      {
        _id: new mongoose.Types.ObjectId(enrollmentId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanEnrollment | null>();
  return doc ? toEnrollmentRecord(doc) : null;
}

export async function markEnrollmentExpired(
  restaurantId: string,
  enrollmentId: string,
  session: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  await getEnrollmentModel().updateOne(
    {
      _id: new mongoose.Types.ObjectId(enrollmentId),
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      status: "active",
    },
    { $set: { status: "expired" } },
    { session },
  );
}

export async function createEnrollment(
  params: {
    restaurantId: string;
    customerId: string;
    rules: CampaignRules;
    startedAt: Date;
    expiresAt: Date;
    firstVisit: VisitEntry;
    completed: boolean;
  },
  session: mongoose.ClientSession,
): Promise<EnrollmentRecord> {
  await connectDb();
  const [created] = await getEnrollmentModel().create(
    [
      {
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        customerId: new mongoose.Types.ObjectId(params.customerId),
        rules: params.rules,
        startedAt: params.startedAt,
        expiresAt: params.expiresAt,
        status: params.completed ? "completed" : "active",
        visits: [
          {
            billId: new mongoose.Types.ObjectId(params.firstVisit.billId),
            paidPaise: params.firstVisit.paidPaise,
            at: params.firstVisit.at,
          },
        ],
        spendPaise: params.firstVisit.paidPaise,
      },
    ],
    { session },
  );
  if (!created) throw new Error("Failed to create enrollment");
  return toEnrollmentRecord(created.toObject() as LeanEnrollment);
}

export async function appendVisitToEnrollment(
  params: {
    restaurantId: string;
    enrollmentId: string;
    visit: VisitEntry;
    completed: boolean;
  },
  session: mongoose.ClientSession,
): Promise<EnrollmentRecord | null> {
  await connectDb();
  const doc = await getEnrollmentModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(params.enrollmentId),
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        status: "active",
      },
      {
        $push: {
          visits: {
            billId: new mongoose.Types.ObjectId(params.visit.billId),
            paidPaise: params.visit.paidPaise,
            at: params.visit.at,
          },
        },
        $inc: { spendPaise: params.visit.paidPaise },
        $set: { status: params.completed ? "completed" : "active" },
      },
      { returnDocument: "after", session },
    )
    .lean<LeanEnrollment | null>();
  return doc ? toEnrollmentRecord(doc) : null;
}

export async function deleteEnrollmentById(
  restaurantId: string,
  enrollmentId: string,
  session: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  await getEnrollmentModel().deleteOne(
    {
      _id: new mongoose.Types.ObjectId(enrollmentId),
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
    },
    { session },
  );
}

export async function updateEnrollmentAfterVoid(
  params: {
    restaurantId: string;
    enrollmentId: string;
    visits: VisitEntry[];
    spendPaise: number;
    status: "active" | "completed" | "expired";
  },
  session: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  await getEnrollmentModel().updateOne(
    {
      _id: new mongoose.Types.ObjectId(params.enrollmentId),
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    },
    {
      $set: {
        visits: params.visits.map((v) => ({
          billId: new mongoose.Types.ObjectId(v.billId),
          paidPaise: v.paidPaise,
          at: v.at,
        })),
        spendPaise: Math.max(0, params.spendPaise),
        status: params.status,
      },
    },
    { session },
  );
}

export async function createReward(
  params: {
    restaurantId: string;
    customerId: string;
    enrollmentId: string;
    amountPaise: number;
    minBillPaise: number;
    expiresAt: Date;
  },
  session: mongoose.ClientSession,
): Promise<RewardRecord> {
  await connectDb();
  const [created] = await getRewardModel().create(
    [
      {
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        customerId: new mongoose.Types.ObjectId(params.customerId),
        enrollmentId: new mongoose.Types.ObjectId(params.enrollmentId),
        amountPaise: params.amountPaise,
        minBillPaise: params.minBillPaise,
        status: "unlocked",
        expiresAt: params.expiresAt,
        redeemedBillId: null,
      },
    ],
    { session },
  );
  if (!created) throw new Error("Failed to create reward");
  return toRewardRecord(created.toObject() as LeanReward);
}

export async function findRewardById(
  restaurantId: string,
  rewardId: string,
  session?: mongoose.ClientSession,
): Promise<RewardRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(rewardId)) return null;
  await connectDb();
  const doc = await getRewardModel()
    .findOne(
      {
        _id: new mongoose.Types.ObjectId(rewardId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanReward | null>();
  return doc ? toRewardRecord(doc) : null;
}

export async function findRewardByEnrollmentId(
  restaurantId: string,
  enrollmentId: string,
  session?: mongoose.ClientSession,
): Promise<RewardRecord | null> {
  await connectDb();
  const doc = await getRewardModel()
    .findOne(
      {
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
        enrollmentId: new mongoose.Types.ObjectId(enrollmentId),
      },
      null,
      session ? { session } : undefined,
    )
    .lean<LeanReward | null>();
  return doc ? toRewardRecord(doc) : null;
}

export async function claimRewardUnlocked(
  params: {
    restaurantId: string;
    customerId: string;
    rewardId: string;
    billId: string;
    now: Date;
  },
  session: mongoose.ClientSession,
): Promise<RewardRecord | null> {
  if (!mongoose.Types.ObjectId.isValid(params.rewardId)) return null;
  await connectDb();
  const doc = await getRewardModel()
    .findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(params.rewardId),
        restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
        customerId: new mongoose.Types.ObjectId(params.customerId),
        status: "unlocked",
        expiresAt: { $gt: params.now },
      },
      {
        $set: {
          status: "redeemed",
          redeemedBillId: new mongoose.Types.ObjectId(params.billId),
        },
      },
      { returnDocument: "after", session },
    )
    .lean<LeanReward | null>();
  return doc ? toRewardRecord(doc) : null;
}

export async function revokeRewardById(
  restaurantId: string,
  rewardId: string,
  session: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  await getRewardModel().updateOne(
    {
      _id: new mongoose.Types.ObjectId(rewardId),
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      status: "unlocked",
    },
    { $set: { status: "revoked" } },
    { session },
  );
}

export async function restoreRewardById(
  restaurantId: string,
  rewardId: string,
  billId: string,
  session: mongoose.ClientSession,
): Promise<void> {
  await connectDb();
  await getRewardModel().updateOne(
    {
      _id: new mongoose.Types.ObjectId(rewardId),
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      status: "redeemed",
      redeemedBillId: new mongoose.Types.ObjectId(billId),
    },
    { $set: { status: "unlocked", redeemedBillId: null } },
    { session },
  );
}

export async function listRewardsForCustomer(
  restaurantId: string,
  customerId: string,
): Promise<RewardRecord[]> {
  await connectDb();
  const docs = await getRewardModel()
    .find({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      customerId: new mongoose.Types.ObjectId(customerId),
    })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean<LeanReward[]>();
  return docs.map(toRewardRecord);
}

export async function listActiveEnrollmentsByCustomerIds(
  restaurantId: string,
  customerIds: readonly string[],
): Promise<Map<string, EnrollmentRecord>> {
  const validIds = customerIds
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  if (validIds.length === 0) return new Map();

  await connectDb();
  const docs = await getEnrollmentModel()
    .find({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
      customerId: { $in: validIds },
      status: "active",
    })
    .lean<LeanEnrollment[]>();

  const map = new Map<string, EnrollmentRecord>();
  for (const doc of docs) {
    map.set(String(doc.customerId), toEnrollmentRecord(doc));
  }
  return map;
}

export async function aggregateRewardStats(
  restaurantId: string,
  fromDate: Date,
  toDate: Date,
  now: Date,
): Promise<{
  unlocked: number;
  redeemed: number;
  expired: number;
  revoked: number;
  activeUnlocked: number;
  discountPaise: number;
}> {
  await connectDb();
  const rid = new mongoose.Types.ObjectId(restaurantId);
  const rows = await getRewardModel()
    .find({
      restaurantId: rid,
      createdAt: { $gte: fromDate, $lte: toDate },
    })
    .lean<LeanReward[]>();

  let unlocked = 0;
  let redeemed = 0;
  let expired = 0;
  let revoked = 0;
  let activeUnlocked = 0;
  let discountPaise = 0;

  for (const r of rows) {
    if (r.status === "redeemed") {
      redeemed += 1;
      discountPaise += r.amountPaise;
    } else if (r.status === "revoked") {
      revoked += 1;
    } else if (r.expiresAt.getTime() <= now.getTime()) {
      expired += 1;
    } else {
      unlocked += 1;
      activeUnlocked += 1;
    }
  }
  return { unlocked: unlocked + redeemed, redeemed, expired, revoked, activeUnlocked, discountPaise };
}

export async function extendDeadlinesForResume(
  restaurantId: string,
  extendMs: number,
  session: mongoose.ClientSession,
): Promise<void> {
  if (extendMs <= 0) return;
  await connectDb();
  const rid = new mongoose.Types.ObjectId(restaurantId);
  const activeEnrollments = await getEnrollmentModel()
    .find({ restaurantId: rid, status: "active" }, { _id: 1, expiresAt: 1 }, { session })
    .lean<{ _id: mongoose.Types.ObjectId; expiresAt: Date }[]>();

  for (const e of activeEnrollments) {
    await getEnrollmentModel().updateOne(
      { _id: e._id, restaurantId: rid },
      { $set: { expiresAt: new Date(e.expiresAt.getTime() + extendMs) } },
      { session },
    );
  }

  const unlockedRewards = await getRewardModel()
    .find({ restaurantId: rid, status: "unlocked" }, { _id: 1, expiresAt: 1 }, { session })
    .lean<{ _id: mongoose.Types.ObjectId; expiresAt: Date }[]>();

  for (const r of unlockedRewards) {
    await getRewardModel().updateOne(
      { _id: r._id, restaurantId: rid },
      { $set: { expiresAt: new Date(r.expiresAt.getTime() + extendMs) } },
      { session },
    );
  }
}

export async function syncLoyaltyIndexes(): Promise<void> {
  await connectDb();
  await Promise.all([
    getCampaignModel().syncIndexes(),
    getEnrollmentModel().syncIndexes(),
    getRewardModel().syncIndexes(),
  ]);
}
