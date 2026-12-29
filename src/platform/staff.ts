import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/phone";
import { generateTemporaryPassword } from "@/lib/secrets";
import { writeAuditLog } from "./audit";
import { buildStaffUsername, revokeAllUserSessions } from "./auth";
import { getAuthStateByUserId, getAuthStateModel, listStaffAuthStates } from "./authState";
import { connectDb } from "./db";
import { AppError } from "./errors";
import { lookupIdempotency, saveIdempotency } from "./idempotency";
import { provisionUserAccount, resetUserSecret } from "./session";

export const createStaffSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(10).max(20),
});

export const updateStaffSchema = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  active: z.boolean().optional(),
  unlock: z.boolean().optional(),
});

export async function listRestaurantStaff(restaurantId: string) {
  const rows = await listStaffAuthStates(restaurantId);
  return rows.map((r) => ({
    id: r.authUserId,
    name: r.name,
    phone: r.phone,
    role: r.role,
    active: r.active,
    mustChangeSecret: r.mustChangeSecret,
    lockedUntil: r.lockedUntil ?? null,
  }));
}

export async function createStaffAccount(params: {
  restaurantId: string;
  actorId: string;
  requestId: string;
  input: z.infer<typeof createStaffSchema>;
}) {
  const normalized = normalizeIndianPhone(params.input.phone);
  if (!normalized) {
    throw new AppError("VALIDATION", "Please enter a valid 10-digit Indian mobile number.");
  }

  const username = buildStaffUsername(params.restaurantId, normalized.phone10);
  const temporaryPassword = generateTemporaryPassword(12);

  let authUserId = "";
  try {
    const created = await provisionUserAccount({
      username,
      name: params.input.name,
      phoneE164: normalized.e164,
      restaurantId: params.restaurantId,
      role: "staff",
      secret: temporaryPassword,
      mustChangeSecret: true,
    });
    authUserId = created.authUserId;
  } catch {
    throw new AppError("CONFLICT", "An account with this phone number already exists.");
  }

  await writeAuditLog({
    restaurantId: params.restaurantId,
    actorId: params.actorId,
    role: "owner",
    action: "STAFF_CREATED",
    targetId: authUserId,
    after: { name: params.input.name, role: "staff" },
    requestId: params.requestId,
  });

  return {
    staff: {
      id: authUserId,
      name: params.input.name,
      phone: normalized.e164,
      role: "staff" as const,
      active: true,
      mustChangeSecret: true,
    },
    temporaryPassword,
  };
}

export async function updateStaffAccount(params: {
  restaurantId: string;
  staffUserId: string;
  actorId: string;
  requestId: string;
  input: z.infer<typeof updateStaffSchema>;
}) {
  const target = await getAuthStateByUserId(params.staffUserId);
  if (!target || String(target.restaurantId) !== params.restaurantId || target.role !== "staff") {
    throw new AppError("NOT_FOUND", "Staff member not found.");
  }

  await connectDb();
  const updates: Record<string, unknown> = {};
  if (params.input.name !== undefined) updates.name = params.input.name;
  if (params.input.active !== undefined) updates.active = params.input.active;
  if (params.input.unlock) {
    updates.failedAttempts = 0;
    updates.lockedUntil = null;
  }

  if (Object.keys(updates).length > 0) {
    await getAuthStateModel().updateOne({ authUserId: target.authUserId }, { $set: updates });
  }

  if (params.input.active === false) {
    await revokeAllUserSessions(target.authUserId);
  }

  await writeAuditLog({
    restaurantId: params.restaurantId,
    actorId: params.actorId,
    role: "owner",
    action: params.input.unlock ? "STAFF_UNLOCKED" : "STAFF_UPDATED",
    targetId: target.authUserId,
    before: { name: target.name, active: target.active },
    after: updates,
    requestId: params.requestId,
  });

  return {
    id: target.authUserId,
    name: params.input.name ?? target.name,
    active: params.input.active ?? target.active,
  };
}

export async function resetStaffPassword(params: {
  restaurantId: string;
  staffUserId: string;
  actorId: string;
  requestId: string;
  idempotencyKey: string;
}) {
  const route = `POST /api/v1/staff/${params.staffUserId}/reset-password`;
  const idem = await lookupIdempotency<{ staffId: string; secretAlreadyIssued: boolean }>(
    params.restaurantId,
    route,
    params.idempotencyKey,
    { staffUserId: params.staffUserId },
  );
  if (idem.hit) {
    return { ...idem.response, secretAlreadyIssued: true };
  }

  const target = await getAuthStateByUserId(params.staffUserId);
  if (!target || String(target.restaurantId) !== params.restaurantId || target.role !== "staff") {
    throw new AppError("NOT_FOUND", "Staff member not found.");
  }

  const temporaryPassword = generateTemporaryPassword(12);
  await resetUserSecret({
    targetUserId: target.authUserId,
    targetRole: "staff",
    newSecret: temporaryPassword,
    actorId: params.actorId,
    actorRole: "owner",
    restaurantId: params.restaurantId,
    requestId: params.requestId,
  });

  // Never store plaintext temporary passwords inside idempotencyKeys (TRD §5).
  await saveIdempotency({
    restaurantId: params.restaurantId,
    route,
    key: params.idempotencyKey,
    requestHash: idem.requestHash,
    response: { staffId: target.authUserId, secretAlreadyIssued: true },
    status: 200,
  });

  return {
    staffId: target.authUserId,
    temporaryPassword,
    secretAlreadyIssued: false,
  };
}
