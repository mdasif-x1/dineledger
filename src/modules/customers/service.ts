import { buildWaLink, normalizeIndianPhone } from "@/lib/phone";
import { generateTemporaryPin } from "@/lib/secrets";
import { writeAuditLog } from "@/platform/audit";
import { buildCustomerUsername } from "@/platform/auth";
import { getAuthStateByUserId, unlockAuthState } from "@/platform/authState";
import { AppError } from "@/platform/errors";
import { lookupIdempotency, saveIdempotency } from "@/platform/idempotency";
import type { AppRole } from "@/platform/routeRegistry";
import { provisionUserAccount, resetUserSecret } from "@/platform/session";
import {
  applyCustomerVoidRecompute,
  attachCustomerAuthUser,
  countCustomersStats,
  findCustomerByAuthUserId,
  findCustomerById,
  findCustomerByPhone,
  listCustomersPaginated,
  recordCustomerPaidBill,
  rotateCustomerRedeemCode,
  syncCustomerIndexes,
  upsertCustomer,
  type CustomerRecord,
} from "./repo";

export type { CustomerRecord };
export {
  applyCustomerVoidRecompute,
  countCustomersStats,
  findCustomerByAuthUserId,
  findCustomerById,
  listCustomersPaginated,
  recordCustomerPaidBill,
  rotateCustomerRedeemCode,
  syncCustomerIndexes,
  upsertCustomer,
};

export async function hasCustomerPaidSince(
  restaurantId: string,
  phoneE164: string,
  since: Date,
): Promise<boolean> {
  const customer = await findCustomerByPhone(restaurantId, phoneE164);
  if (!customer?.lastPaidAt) return false;
  return new Date(customer.lastPaidAt).getTime() >= since.getTime();
}

/** Staff lookup returns only name, hasLogin, locked flag (loyalty fields merged in T7). */
export async function lookupCustomerForCounter(restaurantId: string, rawPhone: string) {
  const normalized = normalizeIndianPhone(rawPhone);
  if (!normalized) {
    throw new AppError("VALIDATION", "Please enter a valid 10-digit Indian mobile number.");
  }

  const customer = await findCustomerByPhone(restaurantId, normalized.e164);
  if (!customer) {
    return null;
  }

  let locked = false;
  if (customer.authUserId) {
    const authState = await getAuthStateByUserId(customer.authUserId);
    locked = Boolean(
      authState?.lockedUntil && new Date(authState.lockedUntil).getTime() > Date.now(),
    );
  }

  return {
    id: customer.id,
    name: customer.name,
    hasLogin: Boolean(customer.authUserId),
    locked,
    paidCount: customer.paidCount,
  };
}

export async function createCustomerLogin(params: {
  restaurantId: string;
  customerId: string;
  restaurantName: string;
  actorId: string;
  actorRole: AppRole;
  requestId: string;
  idempotencyKey: string;
  loginUrl: string;
}) {
  const route = `POST /api/v1/customers/${params.customerId}/create-login`;
  const idem = await lookupIdempotency<{ customerId: string; secretAlreadyIssued: boolean }>(
    params.restaurantId,
    route,
    params.idempotencyKey,
    { customerId: params.customerId },
  );
  if (idem.hit) {
    return { ...idem.response, secretAlreadyIssued: true };
  }

  const customer = await findCustomerById(params.restaurantId, params.customerId);
  if (!customer) {
    throw new AppError("NOT_FOUND", "Customer not found.");
  }
  if (customer.authUserId) {
    throw new AppError("CONFLICT", "This customer already has a rewards login.");
  }

  const normalized = normalizeIndianPhone(customer.phone);
  if (!normalized) {
    throw new AppError("VALIDATION", "Customer phone number is invalid.");
  }

  const temporaryPin = generateTemporaryPin();
  const username = buildCustomerUsername(params.restaurantId, normalized.phone10);

  const { authUserId } = await provisionUserAccount({
    username,
    name: customer.name,
    phoneE164: normalized.e164,
    restaurantId: params.restaurantId,
    role: "customer",
    secret: temporaryPin,
    mustChangeSecret: true,
  });

  await attachCustomerAuthUser(params.restaurantId, customer.id, authUserId);

  await writeAuditLog({
    restaurantId: params.restaurantId,
    actorId: params.actorId,
    role: params.actorRole,
    action: "CUSTOMER_LOGIN_CREATED",
    targetId: customer.id,
    requestId: params.requestId,
  });

  // Never store temporaryPin in idempotencyKeys, auditLogs, or logs (TRD §5).
  await saveIdempotency({
    restaurantId: params.restaurantId,
    route,
    key: params.idempotencyKey,
    requestHash: idem.requestHash,
    response: { customerId: customer.id, secretAlreadyIssued: true },
    status: 200,
  });

  const waMessage = `Your ${params.restaurantName} rewards login PIN is ${temporaryPin}. It expires in 72 hours. Log in at ${params.loginUrl} and change your PIN on first login.`;
  return {
    customerId: customer.id,
    temporaryPin,
    waLink: buildWaLink(normalized.e164, waMessage),
    secretAlreadyIssued: false,
  };
}

export async function provisionCustomerLoginPostCommit(params: {
  restaurantId: string;
  customer: CustomerRecord;
  restaurantName: string;
  actorId: string;
  actorRole: AppRole;
  requestId: string;
  loginUrl: string;
}): Promise<
  | { provisioned: true; temporaryPin: string; waLink: string }
  | { provisioned: false; customerNeedsLogin: true }
> {
  if (params.customer.authUserId) {
    return { provisioned: false, customerNeedsLogin: true };
  }
  const normalized = normalizeIndianPhone(params.customer.phone);
  if (!normalized) {
    return { provisioned: false, customerNeedsLogin: true };
  }
  try {
    const temporaryPin = generateTemporaryPin();
    const username = buildCustomerUsername(params.restaurantId, normalized.phone10);
    const { authUserId } = await provisionUserAccount({
      username,
      name: params.customer.name,
      phoneE164: normalized.e164,
      restaurantId: params.restaurantId,
      role: "customer",
      secret: temporaryPin,
      mustChangeSecret: true,
    });
    await attachCustomerAuthUser(params.restaurantId, params.customer.id, authUserId);
    await writeAuditLog({
      restaurantId: params.restaurantId,
      actorId: params.actorId,
      role: params.actorRole,
      action: "CUSTOMER_LOGIN_CREATED",
      targetId: params.customer.id,
      requestId: params.requestId,
    });
    const waMessage = `Your ${params.restaurantName} rewards login PIN is ${temporaryPin}. It expires in 72 hours. Log in at ${params.loginUrl} and change your PIN on first login.`;
    return {
      provisioned: true,
      temporaryPin,
      waLink: buildWaLink(normalized.e164, waMessage),
    };
  } catch {
    // TRD §5: if post-commit account creation fails, stamp stays intact and staff can retry via Create login.
    return { provisioned: false, customerNeedsLogin: true };
  }
}

export async function resetCustomerPin(params: {
  restaurantId: string;
  customerId: string;
  restaurantName: string;
  actorId: string;
  requestId: string;
  idempotencyKey: string;
  loginUrl: string;
}) {
  const route = `POST /api/v1/customers/${params.customerId}/reset-pin`;
  const idem = await lookupIdempotency<{ customerId: string; secretAlreadyIssued: boolean }>(
    params.restaurantId,
    route,
    params.idempotencyKey,
    { customerId: params.customerId },
  );
  if (idem.hit) {
    return { ...idem.response, secretAlreadyIssued: true };
  }

  const customer = await findCustomerById(params.restaurantId, params.customerId);
  if (!customer) {
    throw new AppError("NOT_FOUND", "Customer not found.");
  }
  if (!customer.authUserId) {
    throw new AppError("CONFLICT", "Customer does not have a login yet. Use Create login first.");
  }

  const normalized = normalizeIndianPhone(customer.phone);
  if (!normalized) {
    throw new AppError("VALIDATION", "Customer phone number is invalid.");
  }

  const temporaryPin = generateTemporaryPin();
  await resetUserSecret({
    targetUserId: customer.authUserId,
    targetRole: "customer",
    newSecret: temporaryPin,
    actorId: params.actorId,
    actorRole: "owner",
    restaurantId: params.restaurantId,
    requestId: params.requestId,
  });

  await saveIdempotency({
    restaurantId: params.restaurantId,
    route,
    key: params.idempotencyKey,
    requestHash: idem.requestHash,
    response: { customerId: customer.id, secretAlreadyIssued: true },
    status: 200,
  });

  const waMessage = `Your new ${params.restaurantName} rewards PIN is ${temporaryPin}. It expires in 72 hours. Log in at ${params.loginUrl} and change it immediately.`;
  return {
    customerId: customer.id,
    temporaryPin,
    waLink: buildWaLink(normalized.e164, waMessage),
    secretAlreadyIssued: false,
  };
}

export async function unlockCustomerAccount(params: {
  restaurantId: string;
  customerId: string;
  actorId: string;
  actorRole: AppRole;
  requestId: string;
}): Promise<void> {
  const customer = await findCustomerById(params.restaurantId, params.customerId);
  if (!customer) {
    throw new AppError("NOT_FOUND", "Customer not found.");
  }
  if (!customer.authUserId) {
    throw new AppError("CONFLICT", "Customer does not have a login account.");
  }

  await unlockAuthState(customer.authUserId);
  await writeAuditLog({
    restaurantId: params.restaurantId,
    actorId: params.actorId,
    role: params.actorRole,
    action: "CUSTOMER_UNLOCKED",
    targetId: customer.id,
    requestId: params.requestId,
  });
}
