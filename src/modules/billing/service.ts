import mongoose from "mongoose";
import { normalizeIndianPhone } from "@/lib/phone";
import { getBusinessDate } from "@/lib/time";
import {
  applyCustomerVoidRecompute,
  provisionCustomerLoginPostCommit,
  recordCustomerPaidBill,
  upsertCustomer,
  type CustomerRecord,
} from "@/modules/customers";
import {
  applyStampInTx,
  redeemRewardInTx,
  reverseStampAndRedemptionInTx,
  type ProgressView,
  type UsableRewardView,
} from "@/modules/loyalty";
import { findMenuItemsByIds } from "@/modules/menu";
import { writeAuditLog } from "@/platform/audit";
import { withTransaction } from "@/platform/db";
import { AppError } from "@/platform/errors";
import { lookupIdempotency, saveIdempotency } from "@/platform/idempotency";
import { enforceRateLimit } from "@/platform/ratelimit";
import type { AppRole } from "@/platform/routeRegistry";
import {
  aggregatePaidBillsTotal,
  attachCustomerToPaidBillAtomic,
  findBillById,
  findOpenBillByTableLabel,
  insertOpenBill,
  listAllPaidBillsForCustomer,
  listBillsPaginated,
  listPaidBillsByBusinessDateRange,
  listPaidBillsForCustomer,
  markBillPaidAtomic,
  markBillVoidedAtomic,
  nextBillNumber,
  recomputeCustomerCountersFromBills,
  syncBillingIndexes,
  updateOpenBill,
  type BillLineItem,
  type BillRecord,
} from "./repo";

export type BillPaidHook = (ctx: {
  restaurantId: string;
  billId: string;
  tableLabel: string | null;
  now: Date;
  session: mongoose.ClientSession;
}) => Promise<void>;

const billPaidHooks: BillPaidHook[] = [];

export function registerBillPaidHook(hook: BillPaidHook): void {
  billPaidHooks.push(hook);
}

export function clearBillPaidHooksForTests(): void {
  billPaidHooks.length = 0;
}

export type { BillLineItem, BillRecord };
export {
  aggregatePaidBillsTotal,
  listAllPaidBillsForCustomer,
  listBillsPaginated,
  listPaidBillsByBusinessDateRange,
  listPaidBillsForCustomer,
  syncBillingIndexes,
};

function isMongoDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  );
}

/**
 * Merges duplicate itemIds, validates existence/non-archived under restaurantId,
 * and computes subtotal strictly from server-side menu prices (TRD §6).
 */
async function resolveBillLines(
  restaurantId: string,
  requested: readonly { itemId: string; qty: number }[],
): Promise<{ items: BillLineItem[]; subtotalPaise: number }> {
  const qtyById = new Map<string, number>();
  for (const line of requested) {
    const nextQty = (qtyById.get(line.itemId) ?? 0) + line.qty;
    if (nextQty > 99) {
      throw new AppError("VALIDATION", "Quantity for a single item cannot exceed 99.");
    }
    qtyById.set(line.itemId, nextQty);
  }

  const ids = [...qtyById.keys()];
  const menuItems = await findMenuItemsByIds(restaurantId, ids);
  const byId = new Map(menuItems.map((m) => [m.id, m]));

  const items: BillLineItem[] = [];
  let subtotalPaise = 0;

  for (const [itemId, qty] of qtyById.entries()) {
    const found = byId.get(itemId);
    if (!found || found.archived) {
      throw new AppError("NOT_FOUND", "One or more selected menu items are unavailable.");
    }
    items.push({
      itemId: found.id,
      name: found.name,
      unitPaise: found.pricePaise,
      qty,
    });
    subtotalPaise += found.pricePaise * qty;
  }

  if (items.length === 0 || subtotalPaise <= 0) {
    throw new AppError("VALIDATION", "Bill must contain at least one priced item.");
  }
  return { items, subtotalPaise };
}

function sumCopiedItems(items: readonly BillLineItem[]): number {
  return items.reduce((sum, line) => sum + line.unitPaise * line.qty, 0);
}

export async function createBill(params: {
  restaurantId: string;
  items: readonly { itemId: string; qty: number }[];
  tableLabel?: string;
  actorId: string;
  actorRole: AppRole;
  requestId: string;
  idempotencyKey: string;
}): Promise<BillRecord> {
  const route = "POST /api/v1/bills";
  const payload = { items: params.items, tableLabel: params.tableLabel ?? null };

  const pre = await lookupIdempotency<BillRecord>(
    params.restaurantId,
    route,
    params.idempotencyKey,
    payload,
  );
  if (pre.hit) return pre.response;

  const { items, subtotalPaise } = await resolveBillLines(params.restaurantId, params.items);

  try {
    return await withTransaction(async (session) => {
      const idem = await lookupIdempotency<BillRecord>(
        params.restaurantId,
        route,
        params.idempotencyKey,
        payload,
        session,
      );
      if (idem.hit) return idem.response;

      const number = await nextBillNumber(params.restaurantId, session);
      const bill = await insertOpenBill(
        {
          restaurantId: params.restaurantId,
          number,
          tableLabel: params.tableLabel?.trim() || null,
          items,
          subtotalPaise,
          createdBy: params.actorId,
        },
        session,
      );

      await writeAuditLog(
        {
          restaurantId: params.restaurantId,
          actorId: params.actorId,
          role: params.actorRole,
          action: "BILL_CREATED",
          targetId: bill.id,
          after: { number: bill.number, subtotalPaise: bill.subtotalPaise, lineCount: items.length },
          requestId: params.requestId,
        },
        session,
      );

      await saveIdempotency(
        {
          restaurantId: params.restaurantId,
          route,
          key: params.idempotencyKey,
          requestHash: idem.requestHash,
          response: bill,
          status: 201,
        },
        session,
      );
      return bill;
    });
  } catch (err) {
    if (isMongoDuplicateKeyError(err)) {
      const replay = await lookupIdempotency<BillRecord>(
        params.restaurantId,
        route,
        params.idempotencyKey,
        payload,
      );
      if (replay.hit) return replay.response;
    }
    throw err;
  }
}

export async function editBill(params: {
  restaurantId: string;
  billId: string;
  items: readonly { itemId: string; qty: number }[];
  tableLabel?: string | null;
  version: number;
  actorId: string;
  actorRole: AppRole;
  requestId: string;
}): Promise<BillRecord> {
  const existing = await findBillById(params.restaurantId, params.billId);
  if (!existing) throw new AppError("NOT_FOUND", "Bill not found.");
  if (existing.status !== "open") {
    throw new AppError("CONFLICT", "Only open bills can be edited.");
  }

  const { items, subtotalPaise } = await resolveBillLines(params.restaurantId, params.items);
  const nextTableLabel =
    params.tableLabel === undefined ? existing.tableLabel : params.tableLabel?.trim() || null;

  return withTransaction(async (session) => {
    const updated = await updateOpenBill(
      {
        restaurantId: params.restaurantId,
        billId: params.billId,
        expectedVersion: params.version,
        items,
        subtotalPaise,
        tableLabel: nextTableLabel,
      },
      session,
    );
    if (!updated) {
      throw new AppError("CONFLICT", "Bill was modified or paid by someone else. Please refresh.");
    }
    await writeAuditLog(
      {
        restaurantId: params.restaurantId,
        actorId: params.actorId,
        role: params.actorRole,
        action: "BILL_UPDATED",
        targetId: updated.id,
        before: { subtotalPaise: existing.subtotalPaise, version: existing.version },
        after: { subtotalPaise: updated.subtotalPaise, version: updated.version },
        requestId: params.requestId,
      },
      session,
    );
    return updated;
  });
}

export interface PayBillResult {
  bill: BillRecord;
  progress: ProgressView | null;
  stamped: boolean;
  stampSkipReason?: "NO_CAMPAIGN" | "COOLDOWN" | "BELOW_MIN_BILL";
  rewardUnlocked: UsableRewardView | null;
  temporaryPin?: string;
  waLink?: string;
  secretAlreadyIssued?: boolean;
  customerNeedsLogin?: boolean;
}

const WRONG_REDEEM_LIMIT = { name: "wrong_redeem_code", points: 5, durationSeconds: 900 };

/**
 * Pays an open bill in ONE MongoDB transaction (TRD §8).
 * - Idempotency route and payload hash explicitly include `billId` (DECISIONS.md §4).
 * - Customer login provisioning runs strictly AFTER the transaction commits (TRD §5).
 */
export async function payBill(params: {
  restaurantId: string;
  restaurantName: string;
  loginUrl: string;
  billId: string;
  version: number;
  customer?: { phone: string; name: string };
  rewardId?: string;
  redeemCode?: string;
  createLogin?: boolean;
  actorId: string;
  actorRole: AppRole;
  requestId: string;
  idempotencyKey: string;
}): Promise<PayBillResult> {
  const route = `POST /api/v1/bills/${params.billId}/pay`;
  const normalizedPhone = params.customer ? normalizeIndianPhone(params.customer.phone) : null;
  if (params.customer && !normalizedPhone) {
    throw new AppError("VALIDATION", "Please enter a valid 10-digit Indian mobile number.");
  }

  // CRITICAL (DECISIONS.md §4): include billId in request hash so cross-bill key reuse returns 422.
  const payload = {
    billId: params.billId,
    version: params.version,
    customerPhone: normalizedPhone?.e164 ?? null,
    rewardId: params.rewardId ?? null,
    hasRedeemCode: Boolean(params.redeemCode),
  };

  const pre = await lookupIdempotency<PayBillResult>(
    params.restaurantId,
    route,
    params.idempotencyKey,
    payload,
  );
  if (pre.hit) {
    return { ...pre.response, secretAlreadyIssued: true };
  }

  let wrongCodeCustomerId: string | null = null;
  const postCommitBox: { customer: CustomerRecord | null } = { customer: null };
  let txResult: PayBillResult;

  try {
    txResult = await withTransaction(async (session) => {
      const idem = await lookupIdempotency<PayBillResult>(
        params.restaurantId,
        route,
        params.idempotencyKey,
        payload,
        session,
      );
      if (idem.hit) {
        return { ...idem.response, secretAlreadyIssued: true };
      }

      const existing = await findBillById(params.restaurantId, params.billId, session);
      if (!existing) throw new AppError("NOT_FOUND", "Bill not found.");
      if (existing.status !== "open") {
        throw new AppError("CONFLICT", "Bill is already paid or voided.");
      }
      if (existing.version !== params.version) {
        throw new AppError("CONFLICT", "Bill was updated by someone else. Please refresh.");
      }

      const now = new Date();
      const businessDate = getBusinessDate(now);
      const subtotalPaise = sumCopiedItems(existing.items);

      let customer: CustomerRecord | null = null;
      if (normalizedPhone) {
        customer = await upsertCustomer(
          params.restaurantId,
          normalizedPhone.e164,
          params.customer?.name ?? "",
          session,
        );
      }

      let discountPaise = 0;
      let redeemedRewardId: string | null = null;
      if (params.rewardId && params.redeemCode) {
        if (!customer) {
          throw new AppError("VALIDATION", "Customer phone is required to redeem a reward.");
        }
        try {
          const redemption = await redeemRewardInTx({
            restaurantId: params.restaurantId,
            customer,
            rewardId: params.rewardId,
            redeemCode: params.redeemCode,
            subtotalPaise,
            billId: existing.id,
            now,
            session,
          });
          discountPaise = redemption.discountPaise;
          redeemedRewardId = redemption.reward.id;
        } catch (err) {
          if (err instanceof AppError && (err as AppError & { isWrongRedeemCode?: boolean }).isWrongRedeemCode) {
            wrongCodeCustomerId = customer.id;
          }
          throw err;
        }
      }

      const totalPaise = Math.max(0, subtotalPaise - discountPaise);

      // Stamp uses actual amount paid (totalPaise) after discount (PRD §4.4).
      let stampEnrollmentId: string | null = null;
      let stamped = false;
      let stampSkipReason: PayBillResult["stampSkipReason"];
      let progress: ProgressView | null = null;
      let rewardUnlocked: UsableRewardView | null = null;

      if (customer) {
        const stampRes = await applyStampInTx({
          restaurantId: params.restaurantId,
          customer,
          billId: existing.id,
          totalPaise,
          paidAt: now,
          session,
        });
        stamped = stampRes.stamped;
        stampEnrollmentId = stampRes.enrollmentId ?? null;
        stampSkipReason = stampRes.skipReason;
        progress = stampRes.progress;
        rewardUnlocked = stampRes.rewardUnlocked;

        await recordCustomerPaidBill(
          {
            restaurantId: params.restaurantId,
            customerId: customer.id,
            paidPaise: totalPaise,
            paidAt: now,
            stamped,
          },
          session,
        );
      }

      const paidBill = await markBillPaidAtomic(
        {
          restaurantId: params.restaurantId,
          billId: existing.id,
          expectedVersion: params.version,
          subtotalPaise,
          discountPaise,
          totalPaise,
          customerId: customer?.id ?? null,
          rewardId: redeemedRewardId,
          stampEnrollmentId,
          businessDate,
          paidAt: now,
        },
        session,
      );
      if (!paidBill) {
        throw new AppError("CONFLICT", "Bill was already paid or modified concurrently.");
      }

      for (const hook of billPaidHooks) {
        await hook({
          restaurantId: params.restaurantId,
          billId: paidBill.id,
          tableLabel: paidBill.tableLabel,
          now,
          session,
        });
      }

      await writeAuditLog(
        {
          restaurantId: params.restaurantId,
          actorId: params.actorId,
          role: params.actorRole,
          action: "BILL_PAID",
          targetId: paidBill.id,
          before: { status: "open", version: existing.version },
          after: {
            status: "paid",
            subtotalPaise,
            discountPaise,
            totalPaise,
            stamped,
            redeemedRewardId,
          },
          requestId: params.requestId,
        },
        session,
      );
      if (redeemedRewardId) {
        await writeAuditLog(
          {
            restaurantId: params.restaurantId,
            actorId: params.actorId,
            role: params.actorRole,
            action: "REWARD_REDEEMED",
            targetId: redeemedRewardId,
            after: { billId: paidBill.id, discountPaise },
            requestId: params.requestId,
          },
          session,
        );
      }
      if (stamped && stampEnrollmentId) {
        await writeAuditLog(
          {
            restaurantId: params.restaurantId,
            actorId: params.actorId,
            role: params.actorRole,
            action: "STAMP_ADDED",
            targetId: stampEnrollmentId,
            after: { billId: paidBill.id, paidPaise: totalPaise, rewardUnlockedId: rewardUnlocked?.id ?? null },
            requestId: params.requestId,
          },
          session,
        );
      }

      const storedResult: PayBillResult = {
        bill: paidBill,
        progress,
        stamped,
        ...(stampSkipReason ? { stampSkipReason } : {}),
        rewardUnlocked,
        secretAlreadyIssued: true,
      };

      await saveIdempotency(
        {
          restaurantId: params.restaurantId,
          route,
          key: params.idempotencyKey,
          requestHash: idem.requestHash,
          response: storedResult,
          status: 200,
        },
        session,
      );

      if (customer && !customer.authUserId && params.createLogin !== false) {
        postCommitBox.customer = customer;
      }

      return { ...storedResult, secretAlreadyIssued: false };
    });
  } catch (err) {
    if (wrongCodeCustomerId) {
      await enforceRateLimit(
        WRONG_REDEEM_LIMIT,
        `${params.restaurantId}:redeem_fail:${wrongCodeCustomerId}`,
      );
    }
    if (isMongoDuplicateKeyError(err)) {
      const replay = await lookupIdempotency<PayBillResult>(
        params.restaurantId,
        route,
        params.idempotencyKey,
        payload,
      );
      if (replay.hit) return { ...replay.response, secretAlreadyIssued: true };
    }
    throw err;
  }

  // Strictly AFTER transaction commit: provision customer login if needed (TRD §5).
  if (postCommitBox.customer && !txResult.secretAlreadyIssued) {
    const prov = await provisionCustomerLoginPostCommit({
      restaurantId: params.restaurantId,
      customer: postCommitBox.customer,
      restaurantName: params.restaurantName,
      actorId: params.actorId,
      actorRole: params.actorRole,
      requestId: params.requestId,
      loginUrl: params.loginUrl,
    });
    if (prov.provisioned) {
      return {
        ...txResult,
        temporaryPin: prov.temporaryPin,
        waLink: prov.waLink,
        secretAlreadyIssued: false,
      };
    }
    return { ...txResult, customerNeedsLogin: true };
  }

  return txResult;
}

/**
 * Attaches a customer to a paid bill ONCE on the same IST business day (TRD §8).
 */
export async function attachCustomerToPaidBill(params: {
  restaurantId: string;
  restaurantName: string;
  loginUrl: string;
  billId: string;
  phone: string;
  name: string;
  createLogin?: boolean;
  actorId: string;
  actorRole: AppRole;
  requestId: string;
  idempotencyKey: string;
}): Promise<{
  bill: BillRecord;
  progress: ProgressView | null;
  stamped: boolean;
  stampSkipReason?: "NO_CAMPAIGN" | "COOLDOWN" | "BELOW_MIN_BILL";
  rewardUnlocked: UsableRewardView | null;
  temporaryPin?: string;
  waLink?: string;
  secretAlreadyIssued?: boolean;
  customerNeedsLogin?: boolean;
}> {
  const normalizedPhone = normalizeIndianPhone(params.phone);
  if (!normalizedPhone) {
    throw new AppError("VALIDATION", "Please enter a valid 10-digit Indian mobile number.");
  }

  const route = `POST /api/v1/bills/${params.billId}/customer`;
  const payload = { billId: params.billId, phone: normalizedPhone.e164 };

  const pre = await lookupIdempotency<{
    bill: BillRecord;
    progress: ProgressView | null;
    stamped: boolean;
    stampSkipReason?: "NO_CAMPAIGN" | "COOLDOWN" | "BELOW_MIN_BILL";
    rewardUnlocked: UsableRewardView | null;
    secretAlreadyIssued?: boolean;
  }>(params.restaurantId, route, params.idempotencyKey, payload);
  if (pre.hit) return { ...pre.response, secretAlreadyIssued: true };

  const postCommitBox: { customer: CustomerRecord | null } = { customer: null };
  const txResult = await withTransaction(async (session) => {
    const idem = await lookupIdempotency<{
      bill: BillRecord;
      progress: ProgressView | null;
      stamped: boolean;
      stampSkipReason?: "NO_CAMPAIGN" | "COOLDOWN" | "BELOW_MIN_BILL";
      rewardUnlocked: UsableRewardView | null;
      secretAlreadyIssued?: boolean;
    }>(params.restaurantId, route, params.idempotencyKey, payload, session);
    if (idem.hit) return { ...idem.response, secretAlreadyIssued: true };

    const bill = await findBillById(params.restaurantId, params.billId, session);
    if (!bill) throw new AppError("NOT_FOUND", "Bill not found.");
    if (bill.status !== "paid") {
      throw new AppError("CONFLICT", "Customer can only be attached to a paid bill.");
    }
    if (bill.customerId) {
      throw new AppError("CONFLICT", "A customer is already attached to this bill.");
    }
    const today = getBusinessDate(new Date());
    if (bill.businessDate !== today) {
      throw new AppError("CONFLICT", "Customer can only be attached on the same business day.");
    }

    const customer = await upsertCustomer(
      params.restaurantId,
      normalizedPhone.e164,
      params.name,
      session,
    );

    const stampAt = bill.paidAt ?? new Date();
    const stampRes = await applyStampInTx({
      restaurantId: params.restaurantId,
      customer,
      billId: bill.id,
      totalPaise: bill.totalPaise,
      paidAt: stampAt,
      session,
    });

    await recordCustomerPaidBill(
      {
        restaurantId: params.restaurantId,
        customerId: customer.id,
        paidPaise: bill.totalPaise,
        paidAt: stampAt,
        stamped: stampRes.stamped,
      },
      session,
    );

    const updated = await attachCustomerToPaidBillAtomic(
      {
        restaurantId: params.restaurantId,
        billId: bill.id,
        customerId: customer.id,
        stampEnrollmentId: stampRes.enrollmentId ?? null,
      },
      session,
    );
    if (!updated) {
      throw new AppError("CONFLICT", "Customer was already attached concurrently.");
    }

    await writeAuditLog(
      {
        restaurantId: params.restaurantId,
        actorId: params.actorId,
        role: params.actorRole,
        action: "BILL_CUSTOMER_ATTACHED",
        targetId: updated.id,
        after: { customerId: customer.id, stamped: stampRes.stamped },
        requestId: params.requestId,
      },
      session,
    );

    const stored = {
      bill: updated,
      progress: stampRes.progress,
      stamped: stampRes.stamped,
      ...(stampRes.skipReason ? { stampSkipReason: stampRes.skipReason } : {}),
      rewardUnlocked: stampRes.rewardUnlocked,
      secretAlreadyIssued: true,
    };

    await saveIdempotency(
      {
        restaurantId: params.restaurantId,
        route,
        key: params.idempotencyKey,
        requestHash: idem.requestHash,
        response: stored,
        status: 200,
      },
      session,
    );

    if (!customer.authUserId && params.createLogin !== false) {
      postCommitBox.customer = customer;
    }

    return { ...stored, secretAlreadyIssued: false };
  });

  if (postCommitBox.customer && !txResult.secretAlreadyIssued) {
    const prov = await provisionCustomerLoginPostCommit({
      restaurantId: params.restaurantId,
      customer: postCommitBox.customer,
      restaurantName: params.restaurantName,
      actorId: params.actorId,
      actorRole: params.actorRole,
      requestId: params.requestId,
      loginUrl: params.loginUrl,
    });
    if (prov.provisioned) {
      return {
        ...txResult,
        temporaryPin: prov.temporaryPin,
        waLink: prov.waLink,
        secretAlreadyIssued: false,
      };
    }
    return { ...txResult, customerNeedsLogin: true };
  }

  return txResult;
}

/**
 * Owner-only deterministic void reversal in ONE transaction (DECISIONS.md §2.3).
 */
export async function voidBill(params: {
  restaurantId: string;
  billId: string;
  reason: string;
  actorId: string;
  requestId: string;
  idempotencyKey: string;
}): Promise<{ bill: BillRecord; flags: string[] }> {
  const route = `POST /api/v1/bills/${params.billId}/void`;
  const payload = { billId: params.billId, reason: params.reason.trim() };

  const pre = await lookupIdempotency<{ bill: BillRecord; flags: string[] }>(
    params.restaurantId,
    route,
    params.idempotencyKey,
    payload,
  );
  if (pre.hit) return pre.response;

  return withTransaction(async (session) => {
    const idem = await lookupIdempotency<{ bill: BillRecord; flags: string[] }>(
      params.restaurantId,
      route,
      params.idempotencyKey,
      payload,
      session,
    );
    if (idem.hit) return idem.response;

    const existing = await findBillById(params.restaurantId, params.billId, session);
    if (!existing) throw new AppError("NOT_FOUND", "Bill not found.");
    if (existing.status !== "paid") {
      throw new AppError("CONFLICT", "Only paid bills can be voided.");
    }

    const now = new Date();
    const voided = await markBillVoidedAtomic(
      {
        restaurantId: params.restaurantId,
        billId: existing.id,
        reason: params.reason.trim(),
        voidedAt: now,
        voidedBy: params.actorId,
      },
      session,
    );
    if (!voided) {
      throw new AppError("CONFLICT", "Bill was already voided concurrently.");
    }

    let flags: string[] = [];
    if (existing.customerId) {
      const reversal = await reverseStampAndRedemptionInTx({
        restaurantId: params.restaurantId,
        customerId: existing.customerId,
        billId: existing.id,
        stampEnrollmentId: existing.stampEnrollmentId,
        redeemedRewardId: existing.rewardId,
        now,
        session,
      });
      flags = reversal.flags;

      // Recompute counters strictly from remaining non-voided paid bills.
      const recomputed = await recomputeCustomerCountersFromBills(
        params.restaurantId,
        existing.customerId,
        session,
      );
      await applyCustomerVoidRecompute(
        {
          restaurantId: params.restaurantId,
          customerId: existing.customerId,
          ...recomputed,
        },
        session,
      );
    }

    await writeAuditLog(
      {
        restaurantId: params.restaurantId,
        actorId: params.actorId,
        role: "owner",
        action: "BILL_VOIDED",
        targetId: voided.id,
        before: { status: "paid", totalPaise: existing.totalPaise, customerId: existing.customerId },
        after: { status: "voided", reason: voided.voidReason },
        flags,
        requestId: params.requestId,
      },
      session,
    );

    const response = { bill: voided, flags };
    await saveIdempotency(
      {
        restaurantId: params.restaurantId,
        route,
        key: params.idempotencyKey,
        requestHash: idem.requestHash,
        response,
        status: 200,
      },
      session,
    );
    return response;
  });
}

/**
 * Stage 2 (TRD §9): Adds accepted QR order items into the table's open bill
 * (or opens a new bill for that table) inside the caller's MongoDB transaction.
 */
export async function upsertTableOpenBillItemsInTx(params: {
  restaurantId: string;
  tableLabel: string;
  items: BillLineItem[];
  actorId: string;
  session: mongoose.ClientSession;
}): Promise<BillRecord> {
  const existing = await findOpenBillByTableLabel(
    params.restaurantId,
    params.tableLabel,
    params.session,
  );

  if (!existing) {
    const num = await nextBillNumber(params.restaurantId, params.session);
    const subtotalPaise = params.items.reduce((acc, i) => acc + i.unitPaise * i.qty, 0);
    return insertOpenBill(
      {
        restaurantId: params.restaurantId,
        number: num,
        tableLabel: params.tableLabel,
        items: params.items,
        subtotalPaise,
        createdBy: params.actorId,
      },
      params.session,
    );
  }

  const merged = new Map<string, BillLineItem>();
  for (const line of existing.items) {
    merged.set(line.itemId, { ...line });
  }
  for (const line of params.items) {
    const cur = merged.get(line.itemId);
    if (cur) {
      const nextQty = cur.qty + line.qty;
      if (nextQty > 99) {
        throw new AppError("VALIDATION", `Quantity for "${line.name}" cannot exceed 99 on one bill.`);
      }
      cur.qty = nextQty;
    } else {
      merged.set(line.itemId, { ...line });
    }
  }

  const mergedList = [...merged.values()];
  if (mergedList.length > 100) {
    throw new AppError("VALIDATION", "Bill cannot exceed 100 line items.");
  }
  const subtotalPaise = mergedList.reduce((acc, i) => acc + i.unitPaise * i.qty, 0);
  const updated = await updateOpenBill(
    {
      restaurantId: params.restaurantId,
      billId: existing.id,
      expectedVersion: existing.version,
      items: mergedList,
      subtotalPaise,
      tableLabel: params.tableLabel,
    },
    params.session,
  );
  if (!updated) {
    throw new AppError("CONFLICT", "Table open bill was modified concurrently. Please retry.");
  }
  return updated;
}
