import crypto from "node:crypto";
import { normalizeIndianPhone } from "@/lib/phone";
import {
  registerBillPaidHook,
  upsertTableOpenBillItemsInTx,
  type BillRecord,
} from "@/modules/billing";
import { hasCustomerPaidSince } from "@/modules/customers";
import { findMenuItemsByIds } from "@/modules/menu";
import { writeAuditLog } from "@/platform/audit";
import { withTransaction } from "@/platform/db";
import { AppError } from "@/platform/errors";
import { lookupIdempotency, saveIdempotency } from "@/platform/idempotency";
import { enforceRateLimit, type RateLimitRule } from "@/platform/ratelimit";
import type { AppRole } from "@/platform/routeRegistry";
import {
  cancelNewOrderForSessionAtomic,
  closeTableSessionsAndMarkOrdersPaidInTx,
  countActiveTableOrdersInWindow,
  countDistinctActiveDevicesOnTable,
  findActiveSessionBySecretHash,
  findActiveTableByTokenHash,
  findOrderById,
  findTableById,
  insertOrder,
  insertTable,
  insertTableSession,
  listOrdersForSession,
  listOrdersForStaff,
  listTables,
  syncOrderingIndexes,
  transitionOrderStatusAtomic,
  updateTableDoc,
  type OrderLineRecord,
  type OrderRecord,
  type TableRecord,
} from "./repo";

export type { OrderLineRecord, OrderRecord, TableRecord };
export { syncOrderingIndexes };

export const TABLE_SESSION_COOKIE = "dl_table_session";
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours (PRD §5)
const RECENT_PAID_WINDOW_MS = 6 * 60 * 60 * 1000; // 6 hours same-visit window for already_paid_phone warning

// TRD §9: 5 orders per table session per 10 min
const QR_ORDER_SESSION_LIMIT: RateLimitRule = {
  name: "qr_order",
  points: 5,
  durationSeconds: 10 * 60,
};

let hookRegistered = false;
export function ensureOrderingBillPaidHookRegistered(): void {
  if (hookRegistered) return;
  hookRegistered = true;
  registerBillPaidHook(async ({ restaurantId, billId, tableLabel, now, session }) => {
    await closeTableSessionsAndMarkOrdersPaidInTx(
      { restaurantId, billId, tableLabel, now },
      session,
    );
  });
}

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function generateQrToken(): string {
  return crypto.randomBytes(16).toString("base64url");
}

function generateSessionSecret(): string {
  return crypto.randomBytes(24).toString("base64url");
}

function isDuplicateError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  );
}

export async function getRestaurantTables(restaurantId: string): Promise<TableRecord[]> {
  return listTables(restaurantId);
}

export async function createRestaurantTable(params: {
  restaurantId: string;
  label: string;
  actorId: string;
  requestId: string;
}): Promise<{ table: TableRecord; qrToken: string; qrPath: string }> {
  const qrToken = generateQrToken();
  const qrTokenHash = sha256Hex(qrToken);
  try {
    const table = await insertTable({
      restaurantId: params.restaurantId,
      label: params.label,
      qrTokenHash,
    });
    await writeAuditLog({
      restaurantId: params.restaurantId,
      actorId: params.actorId,
      role: "owner",
      action: "TABLE_CREATED",
      targetId: table.id,
      after: { label: table.label },
      requestId: params.requestId,
    });
    return { table, qrToken, qrPath: `/t/${qrToken}` };
  } catch (err) {
    if (isDuplicateError(err)) {
      throw new AppError("CONFLICT", `Table "${params.label}" already exists.`);
    }
    throw err;
  }
}

export async function updateRestaurantTable(params: {
  restaurantId: string;
  tableId: string;
  label?: string;
  active?: boolean;
  rotateQr?: boolean;
  actorId: string;
  requestId: string;
}): Promise<{ table: TableRecord; qrToken?: string; qrPath?: string }> {
  let qrToken: string | undefined;
  const updates: { label?: string; active?: boolean; qrTokenHash?: string } = {};
  if (params.label !== undefined) updates.label = params.label;
  if (params.active !== undefined) updates.active = params.active;
  if (params.rotateQr) {
    qrToken = generateQrToken();
    updates.qrTokenHash = sha256Hex(qrToken);
  }

  try {
    const updated = await updateTableDoc(params.restaurantId, params.tableId, updates);
    if (!updated) {
      throw new AppError("NOT_FOUND", "Table not found.");
    }
    await writeAuditLog({
      restaurantId: params.restaurantId,
      actorId: params.actorId,
      role: "owner",
      action: params.rotateQr ? "TABLE_QR_ROTATED" : "TABLE_UPDATED",
      targetId: updated.id,
      after: { label: updated.label, active: updated.active, rotated: Boolean(qrToken) },
      requestId: params.requestId,
    });
    return {
      table: updated,
      ...(qrToken ? { qrToken, qrPath: `/t/${qrToken}` } : {}),
    };
  } catch (err) {
    if (isDuplicateError(err)) {
      throw new AppError("CONFLICT", "Another table already uses that label.");
    }
    throw err;
  }
}

/** Starts a 2-hour TableSession from a scanned /t/{token} QR URL. */
export async function startTableSessionFromQr(params: {
  restaurantId: string;
  token: string;
  userAgent: string;
}): Promise<{ tableLabel: string; secret: string; expiresAt: Date }> {
  const tokenHash = sha256Hex(params.token);
  const table = await findActiveTableByTokenHash(params.restaurantId, tokenHash);
  if (!table) {
    throw new AppError("NOT_FOUND", "This table QR code is invalid or inactive.");
  }

  const secret = generateSessionSecret();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const deviceHash = sha256Hex(params.userAgent.trim() || "unknown-device");

  await insertTableSession({
    restaurantId: params.restaurantId,
    tableId: table.id,
    secretHash: sha256Hex(secret),
    deviceHash,
    expiresAt,
  });

  return { tableLabel: table.label, secret, expiresAt };
}

export interface ActiveTableSessionView {
  sessionId: string;
  tableId: string;
  tableLabel: string;
  deviceHash: string;
  expiresAt: Date;
}

export async function getActiveTableSessionFromSecret(
  restaurantId: string,
  rawSecret: string | null | undefined,
): Promise<ActiveTableSessionView | null> {
  if (!rawSecret || rawSecret.length < 16) return null;
  const now = new Date();
  const session = await findActiveSessionBySecretHash(
    restaurantId,
    sha256Hex(rawSecret),
    now,
  );
  if (!session) return null;
  const table = await findTableById(restaurantId, session.tableId);
  if (!table || !table.active) return null;
  return {
    sessionId: session.id,
    tableId: table.id,
    tableLabel: table.label,
    deviceHash: session.deviceHash,
    expiresAt: session.expiresAt,
  };
}

/** Places a QR order (`status: "new"`), verifying menu items & computing PRD §5 warnings. */
export async function createQrOrder(params: {
  restaurantId: string;
  sessionSecret: string | null | undefined;
  items: readonly { itemId: string; qty: number }[];
  customerPhone?: string;
  note?: string;
  idempotencyKey: string;
  requestId: string;
}): Promise<{ order: OrderRecord; replayed: boolean }> {
  const tableSession = await getActiveTableSessionFromSecret(
    params.restaurantId,
    params.sessionSecret,
  );
  if (!tableSession) {
    throw new AppError("UNAUTHENTICATED", "Your table session has ended or is missing. Scan the table QR code to order.");
  }

  let normalizedPhone: string | null = null;
  if (params.customerPhone && params.customerPhone.trim().length > 0) {
    const parsed = normalizeIndianPhone(params.customerPhone);
    if (!parsed) {
      throw new AppError("VALIDATION", "Please enter a valid 10-digit Indian mobile number.");
    }
    normalizedPhone = parsed.e164;
  }

  const route = "POST /api/v1/orders";
  const payload = {
    sessionId: tableSession.sessionId,
    items: params.items,
    customerPhone: normalizedPhone,
    note: (params.note ?? "").trim(),
  };

  const pre = await lookupIdempotency<{ order: OrderRecord }>(
    params.restaurantId,
    route,
    params.idempotencyKey,
    payload,
  );
  if (pre.hit) {
    return { order: pre.response.order, replayed: true };
  }

  await enforceRateLimit(
    QR_ORDER_SESSION_LIMIT,
    `${params.restaurantId}:${tableSession.sessionId}`,
  );

  // Merge duplicate item lines & verify availability + server-side pricing
  const qtyById = new Map<string, number>();
  for (const line of params.items) {
    const nextQty = (qtyById.get(line.itemId) ?? 0) + line.qty;
    if (nextQty > 99) {
      throw new AppError("VALIDATION", "Quantity for a single dish cannot exceed 99.");
    }
    qtyById.set(line.itemId, nextQty);
  }
  const menuItems = await findMenuItemsByIds(params.restaurantId, [...qtyById.keys()]);
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));
  const lines: OrderLineRecord[] = [];
  let subtotalPaise = 0;

  for (const [itemId, qty] of qtyById.entries()) {
    const found = menuMap.get(itemId);
    if (!found || found.archived || !found.available) {
      throw new AppError("VALIDATION", "One or more selected dishes are currently unavailable.");
    }
    lines.push({
      itemId: found.id,
      name: found.name,
      unitPaise: found.pricePaise,
      qty,
    });
    subtotalPaise += found.pricePaise * qty;
  }

  // Optional check for already_paid_phone warning (outside tx retry side-effects)
  let alreadyPaidRecently = false;
  if (normalizedPhone) {
    alreadyPaidRecently = await hasCustomerPaidSince(
      params.restaurantId,
      normalizedPhone,
      new Date(Date.now() - RECENT_PAID_WINDOW_MS),
    );
  }

  try {
    const order = await withTransaction(async (session) => {
      const idem = await lookupIdempotency<{ order: OrderRecord }>(
        params.restaurantId,
        route,
        params.idempotencyKey,
        payload,
        session,
      );
      if (idem.hit) return idem.response.order;

      const now = new Date();
      // Re-verify active session inside tx in case bill just closed concurrently
      const freshSession = await findActiveSessionBySecretHash(
        params.restaurantId,
        sha256Hex(params.sessionSecret!),
        now,
        session,
      );
      if (!freshSession) {
        throw new AppError("UNAUTHENTICATED", "Your table session has closed.");
      }

      const [activeOrdersCount, otherDeviceCount] = await Promise.all([
        countActiveTableOrdersInWindow(
          params.restaurantId,
          tableSession.tableId,
          new Date(now.getTime() - SESSION_TTL_MS),
          session,
        ),
        countDistinctActiveDevicesOnTable(
          params.restaurantId,
          tableSession.tableId,
          tableSession.deviceHash,
          now,
          session,
        ),
      ]);

      const flags: string[] = [];
      if (activeOrdersCount === 0) flags.push("new_table");
      if (otherDeviceCount > 0) flags.push("second_phone");
      if (alreadyPaidRecently) flags.push("already_paid_phone");

      const created = await insertOrder(
        {
          restaurantId: params.restaurantId,
          tableId: tableSession.tableId,
          tableLabel: tableSession.tableLabel,
          sessionId: tableSession.sessionId,
          items: lines,
          subtotalPaise,
          customerPhone: normalizedPhone,
          note: (params.note ?? "").trim(),
          flags,
        },
        session,
      );

      await writeAuditLog(
        {
          restaurantId: params.restaurantId,
          actorId: `table_session:${tableSession.sessionId}`,
          role: "customer",
          action: "QR_ORDER_CREATED",
          targetId: created.id,
          after: {
            tableLabel: tableSession.tableLabel,
            subtotalPaise,
            flags,
            itemCount: lines.length,
          },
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
          response: { order: created },
          status: 201,
        },
        session,
      );

      return created;
    });

    return { order, replayed: false };
  } catch (err) {
    if (isDuplicateError(err)) {
      const replay = await lookupIdempotency<{ order: OrderRecord }>(
        params.restaurantId,
        route,
        params.idempotencyKey,
        payload,
      );
      if (replay.hit) return { order: replay.response.order, replayed: true };
    }
    throw err;
  }
}

export async function listMySessionOrders(params: {
  restaurantId: string;
  sessionSecret: string | null | undefined;
}): Promise<{ session: ActiveTableSessionView | null; orders: OrderRecord[] }> {
  const tableSession = await getActiveTableSessionFromSecret(
    params.restaurantId,
    params.sessionSecret,
  );
  if (!tableSession) {
    return { session: null, orders: [] };
  }
  const orders = await listOrdersForSession(params.restaurantId, tableSession.sessionId);
  return { session: tableSession, orders };
}

export async function cancelOwnQrOrder(params: {
  restaurantId: string;
  sessionSecret: string | null | undefined;
  orderId: string;
  requestId: string;
}): Promise<OrderRecord> {
  const tableSession = await getActiveTableSessionFromSecret(
    params.restaurantId,
    params.sessionSecret,
  );
  if (!tableSession) {
    throw new AppError("UNAUTHENTICATED", "Your table session has ended.");
  }

  const cancelled = await cancelNewOrderForSessionAtomic(
    params.restaurantId,
    params.orderId,
    tableSession.sessionId,
  );
  if (!cancelled) {
    const existing = await findOrderById(params.restaurantId, params.orderId);
    if (!existing || existing.sessionId !== tableSession.sessionId) {
      throw new AppError("NOT_FOUND", "Order not found in your table session.");
    }
    throw new AppError("CONFLICT", "Only New orders can be cancelled before staff accept them.");
  }

  await writeAuditLog({
    restaurantId: params.restaurantId,
    actorId: `table_session:${tableSession.sessionId}`,
    role: "customer",
    action: "QR_ORDER_CANCELLED_BY_GUEST",
    targetId: cancelled.id,
    after: { tableLabel: cancelled.tableLabel, status: cancelled.status },
    requestId: params.requestId,
  });

  return cancelled;
}

export async function listStaffOrdersQueue(params: {
  restaurantId: string;
  status: string;
  since?: string;
  limit: number;
}): Promise<OrderRecord[]> {
  let sinceDate: Date | undefined;
  if (params.since) {
    const parsed = new Date(params.since);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError("VALIDATION", "Invalid since timestamp.");
    }
    sinceDate = parsed;
  }
  return listOrdersForStaff(params.restaurantId, {
    status: params.status,
    since: sinceDate,
    limit: params.limit,
  });
}

export async function updateOrderByStaff(params: {
  restaurantId: string;
  orderId: string;
  action?: "accept" | "served" | "cancel" | "prep";
  prepMinutes?: number;
  actorId: string;
  actorRole: AppRole;
  requestId: string;
}): Promise<{ order: OrderRecord; bill?: BillRecord }> {
  ensureOrderingBillPaidHookRegistered();

  if (params.action === "accept") {
    return withTransaction(async (session) => {
      const existing = await findOrderById(params.restaurantId, params.orderId, session);
      if (!existing) {
        throw new AppError("NOT_FOUND", "Order not found.");
      }
      if (existing.status !== "new") {
        throw new AppError("CONFLICT", `Order is already ${existing.status}.`);
      }

      const bill = await upsertTableOpenBillItemsInTx({
        restaurantId: params.restaurantId,
        tableLabel: existing.tableLabel,
        items: existing.items,
        actorId: params.actorId,
        session,
      });

      const updated = await transitionOrderStatusAtomic(
        {
          restaurantId: params.restaurantId,
          orderId: existing.id,
          allowedFrom: ["new"],
          nextStatus: "accepted",
          billId: bill.id,
          ...(params.prepMinutes !== undefined ? { prepMinutes: params.prepMinutes } : {}),
        },
        session,
      );
      if (!updated) {
        throw new AppError("CONFLICT", "Order was already processed concurrently.");
      }

      await writeAuditLog(
        {
          restaurantId: params.restaurantId,
          actorId: params.actorId,
          role: params.actorRole,
          action: "QR_ORDER_ACCEPTED",
          targetId: updated.id,
          after: {
            tableLabel: updated.tableLabel,
            billId: bill.id,
            billNumber: bill.number,
            prepMinutes: updated.prepMinutes,
          },
          requestId: params.requestId,
        },
        session,
      );

      return { order: updated, bill };
    });
  }

  if (params.action === "served") {
    const updated = await transitionOrderStatusAtomic({
      restaurantId: params.restaurantId,
      orderId: params.orderId,
      allowedFrom: ["accepted"],
      nextStatus: "served",
      ...(params.prepMinutes !== undefined ? { prepMinutes: params.prepMinutes } : {}),
    });
    if (!updated) {
      const existing = await findOrderById(params.restaurantId, params.orderId);
      if (!existing) throw new AppError("NOT_FOUND", "Order not found.");
      throw new AppError("CONFLICT", "Only Accepted orders can be marked Served.");
    }
    return { order: updated };
  }

  if (params.action === "cancel") {
    const updated = await transitionOrderStatusAtomic({
      restaurantId: params.restaurantId,
      orderId: params.orderId,
      allowedFrom: ["new", "accepted"],
      nextStatus: "cancelled",
    });
    if (!updated) {
      const existing = await findOrderById(params.restaurantId, params.orderId);
      if (!existing) throw new AppError("NOT_FOUND", "Order not found.");
      throw new AppError("CONFLICT", "Served or Paid orders cannot be cancelled.");
    }
    await writeAuditLog({
      restaurantId: params.restaurantId,
      actorId: params.actorId,
      role: params.actorRole,
      action: "QR_ORDER_CANCELLED_BY_STAFF",
      targetId: updated.id,
      after: { tableLabel: updated.tableLabel },
      requestId: params.requestId,
    });
    return { order: updated };
  }

  // Update prepMinutes only
  if (params.prepMinutes === undefined) {
    throw new AppError("VALIDATION", "Specify an action or prepMinutes.");
  }
  const updated = await transitionOrderStatusAtomic({
    restaurantId: params.restaurantId,
    orderId: params.orderId,
    allowedFrom: ["new", "accepted"],
    prepMinutes: params.prepMinutes,
  });
  if (!updated) {
    const existing = await findOrderById(params.restaurantId, params.orderId);
    if (!existing) throw new AppError("NOT_FOUND", "Order not found.");
    throw new AppError("CONFLICT", "Preparation time can only be updated for New or Accepted orders.");
  }
  return { order: updated };
}
