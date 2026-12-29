import crypto from "node:crypto";
import type mongoose from "mongoose";
import { computeRewardPaise } from "@/lib/money";
import { rotateCustomerRedeemCode, type CustomerRecord } from "@/modules/customers";
import { registerSuspensionResumeHook } from "@/platform/admin";
import { writeAuditLog } from "@/platform/audit";
import { withTransaction } from "@/platform/db";
import { AppError } from "@/platform/errors";
import type { AppRole } from "@/platform/routeRegistry";
import {
  aggregateRewardStats,
  appendVisitToEnrollment,
  claimRewardUnlocked,
  createEnrollment,
  createReward,
  deactivateActiveCampaign,
  deleteEnrollmentById,
  extendDeadlinesForResume,
  findActiveCampaign,
  findActiveEnrollment,
  findEnrollmentById,
  findLatestCampaignVersion,
  findRewardByEnrollmentId,
  findRewardById,
  insertCampaign,
  listActiveEnrollmentsByCustomerIds,
  listRewardsForCustomer,
  markEnrollmentExpired,
  restoreRewardById,
  revokeRewardById,
  syncLoyaltyIndexes,
  updateEnrollmentAfterVoid,
  type CampaignRecord,
  type CampaignRules,
  type EnrollmentRecord,
  type RewardRecord,
} from "./repo";
import type { CampaignSettingsInput } from "./schema";

export type { CampaignRecord, CampaignRules, EnrollmentRecord, RewardRecord };
export {
  aggregateRewardStats,
  findActiveCampaign,
  listActiveEnrollmentsByCustomerIds,
  syncLoyaltyIndexes,
};

export const STAMP_COOLDOWN_MS = 3 * 60 * 60 * 1000; // PRD §4.4: 1 stamp per 3 hours
const DAY_MS = 24 * 60 * 60 * 1000;

let resumeHookRegistered = false;
export function ensureLoyaltyResumeHookRegistered(): void {
  if (resumeHookRegistered) return;
  resumeHookRegistered = true;
  registerSuspensionResumeHook(async ({ restaurantId, extendMs, session }) => {
    await extendDeadlinesForResume(restaurantId, extendMs, session);
  });
}
ensureLoyaltyResumeHookRegistered();

export interface ProgressView {
  enrollmentId: string;
  visitsCompleted: number;
  visitsRequired: number;
  spendPaise: number;
  daysLeft: number;
  expiresAt: string;
  rules: CampaignRules;
}

export interface UsableRewardView {
  id: string;
  amountPaise: number;
  minBillPaise: number;
  expiresAt: string;
  daysLeft: number;
}

export interface LoyaltySnapshot {
  campaignActive: boolean;
  progress: ProgressView | null;
  usableRewards: UsableRewardView[];
  allRewards: Array<
    UsableRewardView & { status: "unlocked" | "redeemed" | "expired" | "revoked"; redeemedBillId: string | null }
  >;
}

function daysRemaining(expiresAt: Date, now: Date): number {
  const diff = expiresAt.getTime() - now.getTime();
  if (diff <= 0) return 0;
  return Math.ceil(diff / DAY_MS);
}

function toProgressView(enrollment: EnrollmentRecord, now: Date): ProgressView {
  return {
    enrollmentId: enrollment.id,
    visitsCompleted: enrollment.visits.length,
    visitsRequired: enrollment.rules.visitsRequired,
    spendPaise: enrollment.spendPaise,
    daysLeft: daysRemaining(enrollment.expiresAt, now),
    expiresAt: enrollment.expiresAt.toISOString(),
    rules: enrollment.rules,
  };
}

function toUsableRewardView(reward: RewardRecord, now: Date): UsableRewardView {
  return {
    id: reward.id,
    amountPaise: reward.amountPaise,
    minBillPaise: reward.minBillPaise,
    expiresAt: reward.expiresAt.toISOString(),
    daysLeft: daysRemaining(reward.expiresAt, now),
  };
}

function codesEqualTimingSafe(provided: string, expected: string): boolean {
  const a = Buffer.from(provided.trim().toUpperCase(), "utf8");
  const b = Buffer.from(expected.trim().toUpperCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function getActiveCampaignRules(restaurantId: string): Promise<CampaignRecord | null> {
  return findActiveCampaign(restaurantId);
}

/**
 * Updating rules deactivates the previous campaign and inserts a new version
 * inside one transaction (TRD §7). Existing active enrollments keep their snapshot.
 */
export async function updateCampaignRules(params: {
  restaurantId: string;
  input: CampaignSettingsInput;
  actorId: string;
  actorRole: AppRole;
  requestId: string;
}): Promise<CampaignRecord | null> {
  return withTransaction(async (session) => {
    const previous = await deactivateActiveCampaign(params.restaurantId, session);
    if (!params.input.active) {
      await writeAuditLog(
        {
          restaurantId: params.restaurantId,
          actorId: params.actorId,
          role: params.actorRole,
          action: "CAMPAIGN_DEACTIVATED",
          targetId: previous?.id ?? null,
          before: previous,
          after: null,
          requestId: params.requestId,
        },
        session,
      );
      return null;
    }

    const latestVersion = await findLatestCampaignVersion(params.restaurantId, session);
    const created = await insertCampaign(
      {
        restaurantId: params.restaurantId,
        version: latestVersion + 1,
        visitsRequired: params.input.visitsRequired,
        cycleDays: params.input.cycleDays,
        rateBps: params.input.rateBps,
        capPaise: params.input.capPaise,
        floorPaise: params.input.floorPaise,
        rewardValidDays: params.input.rewardValidDays,
        minBillPaise: params.input.minBillPaise,
        minRedeemMultiplier: params.input.minRedeemMultiplier,
        active: true,
      },
      session,
    );

    await writeAuditLog(
      {
        restaurantId: params.restaurantId,
        actorId: params.actorId,
        role: params.actorRole,
        action: "CAMPAIGN_UPDATED",
        targetId: created.id,
        before: previous,
        after: created,
        requestId: params.requestId,
      },
      session,
    );
    return created;
  });
}

/**
 * Evaluates cycle and reward expiry on read (no background job needed, TRD §7).
 */
export async function getCustomerLoyaltySnapshot(
  restaurantId: string,
  customerId: string,
  now: Date = new Date(),
): Promise<LoyaltySnapshot> {
  const [campaign, enrollment, rewards] = await Promise.all([
    findActiveCampaign(restaurantId),
    findActiveEnrollment(restaurantId, customerId),
    listRewardsForCustomer(restaurantId, customerId),
  ]);

  const activeProgress =
    enrollment && enrollment.expiresAt.getTime() > now.getTime()
      ? toProgressView(enrollment, now)
      : null;

  const mappedRewards = rewards.map((r) => {
    const effectiveStatus: "unlocked" | "redeemed" | "expired" | "revoked" =
      r.status === "unlocked" && r.expiresAt.getTime() <= now.getTime()
        ? "expired"
        : r.status;
    return {
      ...toUsableRewardView(r, now),
      status: effectiveStatus,
      redeemedBillId: r.redeemedBillId,
    };
  });

  return {
    campaignActive: Boolean(campaign),
    progress: activeProgress,
    usableRewards: mappedRewards
      .filter((r) => r.status === "unlocked")
      .map(({ id, amountPaise, minBillPaise, expiresAt, daysLeft }) => ({
        id,
        amountPaise,
        minBillPaise,
        expiresAt,
        daysLeft,
      })),
    allRewards: mappedRewards,
  };
}

export interface ApplyStampResult {
  stamped: boolean;
  skipReason?: "NO_CAMPAIGN" | "COOLDOWN" | "BELOW_MIN_BILL";
  enrollmentId?: string;
  cycleCompleted: boolean;
  rewardUnlocked: UsableRewardView | null;
  progress: ProgressView | null;
}

/**
 * Applies a loyalty stamp inside the caller's MongoDB transaction (TRD §8).
 * Never edits bills or performs external calls.
 */
export async function applyStampInTx(params: {
  restaurantId: string;
  customer: CustomerRecord;
  billId: string;
  totalPaise: number; // actual paid amount after any reward discount!
  paidAt: Date;
  session: mongoose.ClientSession;
}): Promise<ApplyStampResult> {
  const { restaurantId, customer, billId, totalPaise, paidAt, session } = params;

  // 1. Check 3-hour stamp cooldown strictly against persisted lastStampedAt.
  if (
    customer.lastStampedAt &&
    paidAt.getTime() - customer.lastStampedAt.getTime() < STAMP_COOLDOWN_MS
  ) {
    const existing = await findActiveEnrollment(restaurantId, customer.id, session);
    const active = existing && existing.expiresAt.getTime() > paidAt.getTime() ? existing : null;
    return {
      stamped: false,
      skipReason: "COOLDOWN",
      cycleCompleted: false,
      rewardUnlocked: null,
      progress: active ? toProgressView(active, paidAt) : null,
    };
  }

  // 2. Check existing active enrollment; expire it if overdue.
  let active = await findActiveEnrollment(restaurantId, customer.id, session);
  if (active && active.expiresAt.getTime() <= paidAt.getTime()) {
    await markEnrollmentExpired(restaurantId, active.id, session);
    active = null;
  }

  // 3. Determine governing rules (existing cycle keeps snapshot; new cycle uses active campaign).
  let activeCampaign: CampaignRecord | null = null;
  if (!active) {
    activeCampaign = await findActiveCampaign(restaurantId, session);
    if (!activeCampaign) {
      return {
        stamped: false,
        skipReason: "NO_CAMPAIGN",
        cycleCompleted: false,
        rewardUnlocked: null,
        progress: null,
      };
    }
  }

  const rules: CampaignRules = active
    ? active.rules
    : {
        version: activeCampaign!.version,
        visitsRequired: activeCampaign!.visitsRequired,
        cycleDays: activeCampaign!.cycleDays,
        rateBps: activeCampaign!.rateBps,
        capPaise: activeCampaign!.capPaise,
        floorPaise: activeCampaign!.floorPaise,
        rewardValidDays: activeCampaign!.rewardValidDays,
        minBillPaise: activeCampaign!.minBillPaise,
        minRedeemMultiplier: activeCampaign!.minRedeemMultiplier,
      };

  // 4. Check minimum bill against actual amount paid.
  if (totalPaise < rules.minBillPaise) {
    return {
      stamped: false,
      skipReason: "BELOW_MIN_BILL",
      cycleCompleted: false,
      rewardUnlocked: null,
      progress: active ? toProgressView(active, paidAt) : null,
    };
  }

  // 5. Create new enrollment or append visit to existing one.
  let updated: EnrollmentRecord;
  if (!active) {
    const completed = 1 >= rules.visitsRequired;
    updated = await createEnrollment(
      {
        restaurantId,
        customerId: customer.id,
        rules,
        startedAt: paidAt,
        expiresAt: new Date(paidAt.getTime() + rules.cycleDays * DAY_MS),
        firstVisit: { billId, paidPaise: totalPaise, at: paidAt },
        completed,
      },
      session,
    );
  } else {
    const nextCount = active.visits.length + 1;
    const completed = nextCount >= rules.visitsRequired;
    const res = await appendVisitToEnrollment(
      {
        restaurantId,
        enrollmentId: active.id,
        visit: { billId, paidPaise: totalPaise, at: paidAt },
        completed,
      },
      session,
    );
    if (!res) {
      throw new AppError("CONFLICT", "Loyalty cycle changed concurrently. Please retry.");
    }
    updated = res;
  }

  // 6. On completing required visits, unlock a single reward with locked-in formula.
  let rewardUnlocked: UsableRewardView | null = null;
  const cycleCompleted = updated.status === "completed";
  if (cycleCompleted) {
    const amountPaise = computeRewardPaise({
      spendPaise: updated.spendPaise,
      rateBps: rules.rateBps,
      floorPaise: rules.floorPaise,
      capPaise: rules.capPaise,
    });
    if (amountPaise > 0) {
      const reward = await createReward(
        {
          restaurantId,
          customerId: customer.id,
          enrollmentId: updated.id,
          amountPaise,
          minBillPaise: amountPaise * rules.minRedeemMultiplier,
          expiresAt: new Date(paidAt.getTime() + rules.rewardValidDays * DAY_MS),
        },
        session,
      );
      rewardUnlocked = toUsableRewardView(reward, paidAt);
    }
  }

  return {
    stamped: true,
    enrollmentId: updated.id,
    cycleCompleted,
    rewardUnlocked,
    progress: cycleCompleted ? null : toProgressView(updated, paidAt),
  };
}

/**
 * Validates and redeems a reward atomically inside the pay transaction.
 * Rotates the customer's 6-character redeemCode upon redemption (TRD §8).
 */
export async function redeemRewardInTx(params: {
  restaurantId: string;
  customer: CustomerRecord;
  rewardId: string;
  redeemCode: string;
  subtotalPaise: number;
  billId: string;
  now: Date;
  session: mongoose.ClientSession;
}): Promise<{ reward: RewardRecord; discountPaise: number; wrongCode?: boolean }> {
  const { restaurantId, customer, rewardId, redeemCode, subtotalPaise, billId, now, session } = params;

  const existing = await findRewardById(restaurantId, rewardId, session);
  if (!existing || existing.customerId !== customer.id) {
    throw new AppError("NOT_FOUND", "Reward not found for this customer.");
  }
  if (existing.status !== "unlocked") {
    throw new AppError("CONFLICT", "This reward has already been used or revoked.");
  }
  if (existing.expiresAt.getTime() <= now.getTime()) {
    throw new AppError("CONFLICT", "This reward has expired.");
  }
  if (subtotalPaise < existing.minBillPaise) {
    throw new AppError(
      "VALIDATION",
      `Bill subtotal must meet the minimum redemption amount of ₹${Math.ceil(existing.minBillPaise / 100)}.`,
    );
  }
  if (!codesEqualTimingSafe(redeemCode, customer.redeemCode)) {
    // Caller tracks wrong-code rate limit outside the rolled-back transaction.
    const err = new AppError("VALIDATION", "Invalid redemption code.");
    (err as AppError & { isWrongRedeemCode?: boolean }).isWrongRedeemCode = true;
    throw err;
  }

  const claimed = await claimRewardUnlocked(
    { restaurantId, customerId: customer.id, rewardId, billId, now },
    session,
  );
  if (!claimed) {
    throw new AppError("CONFLICT", "This reward was redeemed concurrently or expired.");
  }

  // Rotate customer redeem code so the same code can never be replayed.
  await rotateCustomerRedeemCode(restaurantId, customer.id, session);

  const discountPaise = Math.min(claimed.amountPaise, subtotalPaise);
  return { reward: claimed, discountPaise };
}

/**
 * Deterministic single-transaction reversal for voided paid bills (DECISIONS.md §2.3).
 */
export async function reverseStampAndRedemptionInTx(params: {
  restaurantId: string;
  customerId: string;
  billId: string;
  stampEnrollmentId: string | null;
  redeemedRewardId: string | null;
  now: Date;
  session: mongoose.ClientSession;
}): Promise<{
  flags: string[];
  deletedEnrollment: boolean;
  reopenedEnrollment: boolean;
  revokedRewardId: string | null;
  restoredRewardId: string | null;
}> {
  const { restaurantId, customerId, billId, stampEnrollmentId, redeemedRewardId, now, session } = params;
  const flags: string[] = [];
  let deletedEnrollment = false;
  let reopenedEnrollment = false;
  let revokedRewardId: string | null = null;
  let restoredRewardId: string | null = null;

  if (stampEnrollmentId) {
    const enrollment = await findEnrollmentById(restaurantId, stampEnrollmentId, session);
    if (enrollment) {
      const removedVisit = enrollment.visits.find((v) => v.billId === billId);
      const remainingVisits = enrollment.visits.filter((v) => v.billId !== billId);
      const nextSpend = removedVisit
        ? Math.max(0, enrollment.spendPaise - removedVisit.paidPaise)
        : enrollment.spendPaise;

      if (remainingVisits.length === 0) {
        // Void on Visit #1: delete the empty enrollment so it doesn't block future active cycles.
        if (enrollment.status === "completed") {
          const linkedReward = await findRewardByEnrollmentId(restaurantId, enrollment.id, session);
          if (linkedReward?.status === "unlocked") {
            await revokeRewardById(restaurantId, linkedReward.id, session);
            revokedRewardId = linkedReward.id;
          } else if (linkedReward?.status === "redeemed") {
            flags.push("REWARD_ALREADY_REDEEMED");
          }
        }
        await deleteEnrollmentById(restaurantId, enrollment.id, session);
        deletedEnrollment = true;
      } else if (enrollment.status === "completed") {
        const linkedReward = await findRewardByEnrollmentId(restaurantId, enrollment.id, session);
        if (linkedReward?.status === "unlocked") {
          await revokeRewardById(restaurantId, linkedReward.id, session);
          revokedRewardId = linkedReward.id;
          const newerActive = await findActiveEnrollment(restaurantId, customerId, session);
          if (!newerActive) {
            await updateEnrollmentAfterVoid(
              {
                restaurantId,
                enrollmentId: enrollment.id,
                visits: remainingVisits,
                spendPaise: nextSpend,
                status: "active",
              },
              session,
            );
            reopenedEnrollment = true;
          } else {
            await updateEnrollmentAfterVoid(
              {
                restaurantId,
                enrollmentId: enrollment.id,
                visits: remainingVisits,
                spendPaise: nextSpend,
                status: "completed",
              },
              session,
            );
            flags.push("NEWER_CYCLE_EXISTS");
          }
        } else if (linkedReward?.status === "redeemed") {
          await updateEnrollmentAfterVoid(
            {
              restaurantId,
              enrollmentId: enrollment.id,
              visits: remainingVisits,
              spendPaise: nextSpend,
              status: "completed",
            },
            session,
          );
          flags.push("REWARD_ALREADY_REDEEMED");
        } else {
          await updateEnrollmentAfterVoid(
            {
              restaurantId,
              enrollmentId: enrollment.id,
              visits: remainingVisits,
              spendPaise: nextSpend,
              status: enrollment.status,
            },
            session,
          );
        }
      } else {
        await updateEnrollmentAfterVoid(
          {
            restaurantId,
            enrollmentId: enrollment.id,
            visits: remainingVisits,
            spendPaise: nextSpend,
            status: enrollment.status,
          },
          session,
        );
      }
    }
  }

  if (redeemedRewardId) {
    const reward = await findRewardById(restaurantId, redeemedRewardId, session);
    if (reward && reward.status === "redeemed" && reward.redeemedBillId === billId) {
      if (reward.expiresAt.getTime() > now.getTime()) {
        await restoreRewardById(restaurantId, reward.id, billId, session);
        restoredRewardId = reward.id;
      } else {
        flags.push("REWARD_EXPIRED_ON_VOID");
      }
    }
  }

  return { flags, deletedEnrollment, reopenedEnrollment, revokedRewardId, restoredRewardId };
}
