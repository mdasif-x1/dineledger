import crypto from "node:crypto";
import mongoose from "mongoose";
import { z } from "zod";
import { addDaysToBusinessDate, getBusinessDate } from "@/lib/time";
import { normalizeIndianPhone } from "@/lib/phone";
import { generateTemporaryPassword } from "@/lib/secrets";
import { buildOtpAuthUri, generateTotpBase32Secret, verifyTotpCode } from "@/lib/totp";
import { domainSchema } from "@/modules/restaurant";
import { getRestaurantModel } from "@/modules/restaurant/model";
import {
  buildPlatformAdminUsername,
  buildStaffUsername,
  verifyDummySecret,
  verifyUserCredential,
} from "./auth";
import { getAuthStateByUsername, recordFailedLogin } from "./authState";
import { connectDb, withTransaction } from "./db";
import { getEnv } from "./env";
import { AppError } from "./errors";
import { getPaymentModel, writePlatformAudit } from "./payments";
import { loginWithUsername, provisionUserAccount } from "./session";
import { invalidateTenantCache } from "./tenantCache";

// Hooks registered by the loyalty module (T7) to extend active cycle and
// unlocked reward deadlines atomically when a suspended restaurant resumes.
export type SuspensionResumeHook = (
  params: { restaurantId: string; extendMs: number; session: mongoose.ClientSession },
) => Promise<void>;

const resumeHooks: SuspensionResumeHook[] = [];

export function registerSuspensionResumeHook(hook: SuspensionResumeHook): void {
  resumeHooks.push(hook);
}

export function clearSuspensionResumeHooksForTests(): void {
  resumeHooks.length = 0;
}

function deriveEncryptionKey(): Buffer {
  return crypto.createHash("sha256").update(`totp:${getEnv().AUTH_SECRET}`).digest();
}

export function encryptTotpSecret(base32Secret: string): string {
  const key = deriveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(base32Secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

export function decryptTotpSecret(encoded: string): string {
  const [version, ivB64, tagB64, ctB64] = encoded.split(":");
  if (version !== "v1" || !ivB64 || !tagB64 || !ctB64) {
    throw new Error("Malformed encrypted TOTP secret");
  }
  const key = deriveEncryptionKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(ctB64, "base64url")),
    decipher.final(),
  ]);
  return plain.toString("utf8");
}

export const adminLoginSchema = z.strictObject({
  phone: z.string().trim().min(10).max(20),
  password: z.string().min(1).max(128),
  totpCode: z.string().regex(/^\d{6}$/, "TOTP code must be 6 digits"),
});

export const adminCreateRestaurantSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  tagline: z.string().trim().max(120).optional().default(""),
  isSampleDemo: z.boolean().optional().default(false),
  domains: z.array(domainSchema).min(1).max(10),
  plan: z.string().trim().min(1).max(40).optional().default("standard"),
  paidUntil: z.coerce.date(),
  graceDays: z.number().int().min(0).max(60).optional().default(7),
  ownerName: z.string().trim().min(1).max(100),
  ownerPhone: z.string().trim().min(10).max(20),
});

export const adminPatchRestaurantSchema = z.strictObject({
  domains: z.array(domainSchema).min(1).max(10).optional(),
  plan: z.string().trim().min(1).max(40).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export const adminRecordPaymentSchema = z.strictObject({
  amountPaise: z.number().int().min(1),
  utr: z.string().trim().min(4).max(64),
  paidOn: z.coerce.date(),
  periodEnd: z.coerce.date(),
});

export async function provisionPlatformAdmin(params: {
  name: string;
  phone: string;
  password?: string;
}): Promise<{ authUserId: string; temporaryPassword: string; totpSecret: string; otpAuthUri: string }> {
  const normalized = normalizeIndianPhone(params.phone);
  if (!normalized) {
    throw new AppError("VALIDATION", "Invalid Indian mobile number.");
  }
  const temporaryPassword = params.password ?? generateTemporaryPassword(14);
  const totpSecret = generateTotpBase32Secret(20);
  const username = buildPlatformAdminUsername(normalized.phone10);

  const { authUserId } = await provisionUserAccount({
    username,
    name: params.name,
    phoneE164: normalized.e164,
    restaurantId: null,
    role: "platform_admin",
    secret: temporaryPassword,
    mustChangeSecret: false,
  });

  // Attach encrypted TOTP secret immediately.
  const { getAuthStateModel } = await import("./authState");
  await getAuthStateModel().updateOne(
    { authUserId },
    { $set: { totpSecretEnc: encryptTotpSecret(totpSecret) } },
  );

  return {
    authUserId,
    temporaryPassword,
    totpSecret,
    otpAuthUri: buildOtpAuthUri({
      issuer: "DineLedger Admin",
      accountName: normalized.e164,
      secret: totpSecret,
    }),
  };
}

export async function loginPlatformAdmin(params: {
  input: z.infer<typeof adminLoginSchema>;
  requestId: string;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const normalized = normalizeIndianPhone(params.input.phone);
  if (!normalized) {
    await verifyDummySecret(params.input.password);
    throw new AppError("UNAUTHENTICATED", "Invalid phone number or credentials.");
  }

  const username = buildPlatformAdminUsername(normalized.phone10);
  const state = await getAuthStateByUsername(username);
  if (!state || !state.active || state.role !== "platform_admin" || !state.totpSecretEnc) {
    await verifyDummySecret(params.input.password);
    throw new AppError("UNAUTHENTICATED", "Invalid phone number or credentials.");
  }

  if (state.lockedUntil && new Date(state.lockedUntil).getTime() > now.getTime()) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((new Date(state.lockedUntil).getTime() - now.getTime()) / 1000),
    );
    throw new AppError("LOCKED", "Admin account temporarily locked.", { retryAfterSeconds });
  }

  const passwordOk = await verifyUserCredential(state.authUserId, params.input.password);
  const totpOk = verifyTotpCode(decryptTotpSecret(state.totpSecretEnc), params.input.totpCode, now.getTime());

  if (!passwordOk || !totpOk) {
    const lockInfo = await recordFailedLogin(username, now);
    await writePlatformAudit({
      actorId: state.authUserId,
      action: lockInfo.lockedNow ? "ADMIN_LOCKOUT" : "ADMIN_LOGIN_FAILED",
      requestId: params.requestId,
      at: now,
    });
    if (lockInfo.lockedNow) {
      throw new AppError("LOCKED", "Admin account temporarily locked.", {
        retryAfterSeconds: lockInfo.lockDurationSeconds,
      });
    }
    throw new AppError("UNAUTHENTICATED", "Invalid phone number or credentials.");
  }

  const loginRes = await loginWithUsername({
    username,
    secret: params.input.password,
    allowedRoles: ["platform_admin"],
    restaurantIdForAudit: null,
    requestId: params.requestId,
    now,
  });

  await writePlatformAudit({
    actorId: loginRes.userId,
    action: "ADMIN_LOGIN_OK",
    requestId: params.requestId,
    at: now,
  });

  return loginRes;
}

export type BillingState = "active" | "grace" | "expired" | "suspended";

function computeBillingState(
  status: "active" | "suspended",
  paidUntil: Date,
  graceDays: number,
  now: Date,
): BillingState {
  if (status === "suspended") return "suspended";
  const today = getBusinessDate(now);
  const paidDate = getBusinessDate(paidUntil);
  if (today <= paidDate) return "active";
  const graceEndDate = addDaysToBusinessDate(paidDate, graceDays);
  if (today <= graceEndDate) return "grace";
  return "expired";
}

export async function listAdminRestaurants(options: {
  filter?: "all" | "expiring" | "suspended";
  now?: Date;
} = {}) {
  await connectDb();
  const now = options.now ?? new Date();
  const docs = await getRestaurantModel().find({}).sort({ paidUntil: 1, _id: 1 }).lean();

  const items = docs.map((d) => ({
    id: String(d._id),
    name: d.name,
    domains: [...d.domains],
    status: d.status,
    isSampleDemo: Boolean(d.isSampleDemo),
    plan: d.plan,
    paidUntil: d.paidUntil,
    graceDays: d.graceDays,
    suspendedAt: d.suspendedAt ?? null,
    billingState: computeBillingState(d.status, d.paidUntil, d.graceDays, now),
  }));

  if (options.filter === "suspended") {
    return items.filter((r) => r.status === "suspended");
  }
  if (options.filter === "expiring") {
    const horizon = addDaysToBusinessDate(getBusinessDate(now), 14);
    return items.filter((r) => getBusinessDate(r.paidUntil) <= horizon || r.billingState !== "active");
  }
  return items;
}

export async function createRestaurantWithOwner(params: {
  actorId: string;
  requestId: string;
  input: z.infer<typeof adminCreateRestaurantSchema>;
}) {
  const ownerPhone = normalizeIndianPhone(params.input.ownerPhone);
  if (!ownerPhone) {
    throw new AppError("VALIDATION", "Please enter a valid 10-digit Indian owner mobile number.");
  }

  await connectDb();
  const Restaurant = getRestaurantModel();
  const normalizedDomains = params.input.domains.map((d) => d.toLowerCase());

  let createdId = "";
  try {
    const [created] = await Restaurant.create([
      {
        name: params.input.name,
        tagline: params.input.tagline,
        isSampleDemo: params.input.isSampleDemo,
        domains: normalizedDomains,
        status: "active",
        plan: params.input.plan,
        paidUntil: params.input.paidUntil,
        graceDays: params.input.graceDays,
        suspendedAt: null,
      },
    ]);
    if (!created) throw new Error("Restaurant creation returned empty result");
    createdId = String(created._id);
  } catch (err: unknown) {
    const code = (err as { code?: number }).code;
    if (code === 11000) {
      throw new AppError("CONFLICT", "One or more domains are already assigned to another restaurant.");
    }
    throw err;
  }

  const temporaryPassword = generateTemporaryPassword(12);
  let ownerUserId = "";
  try {
    const owner = await provisionUserAccount({
      username: buildStaffUsername(createdId, ownerPhone.phone10),
      name: params.input.ownerName,
      phoneE164: ownerPhone.e164,
      restaurantId: createdId,
      role: "owner",
      secret: temporaryPassword,
      mustChangeSecret: true,
    });
    ownerUserId = owner.authUserId;
  } catch (err) {
    // Roll back orphan restaurant document if owner creation fails.
    await Restaurant.deleteOne({ _id: new mongoose.Types.ObjectId(createdId) });
    throw err;
  }

  invalidateTenantCache(normalizedDomains);

  await writePlatformAudit({
    actorId: params.actorId,
    action: "RESTAURANT_CREATED",
    restaurantId: createdId,
    after: {
      name: params.input.name,
      domains: normalizedDomains,
      plan: params.input.plan,
      paidUntil: params.input.paidUntil,
      ownerUserId,
    },
    requestId: params.requestId,
  });

  return {
    restaurant: {
      id: createdId,
      name: params.input.name,
      domains: normalizedDomains,
      status: "active" as const,
      plan: params.input.plan,
      paidUntil: params.input.paidUntil,
      graceDays: params.input.graceDays,
    },
    owner: {
      id: ownerUserId,
      name: params.input.ownerName,
      phone: ownerPhone.e164,
    },
    temporaryPassword,
  };
}

export async function updateAdminRestaurant(params: {
  actorId: string;
  restaurantId: string;
  requestId: string;
  input: z.infer<typeof adminPatchRestaurantSchema>;
  now?: Date;
}) {
  if (!mongoose.Types.ObjectId.isValid(params.restaurantId)) {
    throw new AppError("NOT_FOUND", "Restaurant not found.");
  }

  const now = params.now ?? new Date();
  const oid = new mongoose.Types.ObjectId(params.restaurantId);
  let oldDomains: string[] = [];
  let newDomains: string[] = [];
  let extendedMs = 0;

  const updated = await withTransaction(async (session) => {
    const Restaurant = getRestaurantModel();
    const current = await Restaurant.findOne({ _id: oid }, null, { session }).lean();
    if (!current) {
      throw new AppError("NOT_FOUND", "Restaurant not found.");
    }
    oldDomains = [...current.domains];

    const setFields: Record<string, unknown> = {};
    if (params.input.domains) {
      setFields.domains = params.input.domains.map((d) => d.toLowerCase());
      newDomains = setFields.domains as string[];
    }
    if (params.input.plan) setFields.plan = params.input.plan;

    let action = "RESTAURANT_UPDATED";
    if (params.input.status === "suspended" && current.status !== "suspended") {
      setFields.status = "suspended";
      setFields.suspendedAt = now;
      action = "RESTAURANT_SUSPENDED";
    } else if (params.input.status === "active" && current.status === "suspended") {
      // Idempotent single-extension resume: clear suspendedAt atomically inside this txn.
      setFields.status = "active";
      const suspendedSince = current.suspendedAt ? new Date(current.suspendedAt) : null;
      setFields.suspendedAt = null;
      if (suspendedSince && now.getTime() > suspendedSince.getTime()) {
        extendedMs = now.getTime() - suspendedSince.getTime();
        for (const hook of resumeHooks) {
          await hook({ restaurantId: params.restaurantId, extendMs: extendedMs, session });
        }
      }
      action = "RESTAURANT_RESUMED";
    }

    if (Object.keys(setFields).length === 0) {
      return current;
    }

    let nextDoc;
    try {
      nextDoc = await Restaurant.findOneAndUpdate(
        { _id: oid, ...(action === "RESTAURANT_RESUMED" ? { status: "suspended" } : {}) },
        { $set: setFields },
        { returnDocument: "after", runValidators: true, session },
      ).lean();
    } catch (err: unknown) {
      if ((err as { code?: number }).code === 11000) {
        throw new AppError("CONFLICT", "One or more domains are already assigned to another restaurant.");
      }
      throw err;
    }
    if (!nextDoc) {
      // Concurrent resume already cleared suspension; treat idempotently.
      return Restaurant.findOne({ _id: oid }, null, { session }).lean();
    }

    await writePlatformAudit(
      {
        actorId: params.actorId,
        action,
        restaurantId: params.restaurantId,
        before: { domains: current.domains, plan: current.plan, status: current.status, suspendedAt: current.suspendedAt },
        after: { ...setFields, extendedMs },
        requestId: params.requestId,
        at: now,
      },
      session,
    );

    return nextDoc;
  });

  invalidateTenantCache([...oldDomains, ...newDomains]);
  if (!updated) throw new AppError("NOT_FOUND", "Restaurant not found.");

  return {
    restaurant: {
      id: String(updated._id),
      name: updated.name,
      domains: [...updated.domains],
      status: updated.status,
      plan: updated.plan,
      paidUntil: updated.paidUntil,
      suspendedAt: updated.suspendedAt ?? null,
    },
    extendedMs,
  };
}

export async function recordManualPayment(params: {
  actorId: string;
  restaurantId: string;
  requestId: string;
  input: z.infer<typeof adminRecordPaymentSchema>;
}) {
  if (!mongoose.Types.ObjectId.isValid(params.restaurantId)) {
    throw new AppError("NOT_FOUND", "Restaurant not found.");
  }

  const oid = new mongoose.Types.ObjectId(params.restaurantId);
  const utrNormalized = params.input.utr.trim().toUpperCase();
  let domainsToInvalidate: string[] = [];

  const result = await withTransaction(async (session) => {
    const Restaurant = getRestaurantModel();
    const restaurant = await Restaurant.findOne({ _id: oid }, null, { session }).lean();
    if (!restaurant) {
      throw new AppError("NOT_FOUND", "Restaurant not found.");
    }
    domainsToInvalidate = [...restaurant.domains];

    let paymentDoc;
    try {
      const [created] = await getPaymentModel().create(
        [
          {
            restaurantId: oid,
            amountPaise: params.input.amountPaise,
            utr: utrNormalized,
            paidOn: params.input.paidOn,
            periodEnd: params.input.periodEnd,
            recordedBy: params.actorId,
          },
        ],
        { session },
      );
      paymentDoc = created;
    } catch (err: unknown) {
      if ((err as { code?: number }).code === 11000) {
        throw new AppError("CONFLICT", "A payment with this UTR has already been recorded.");
      }
      throw err;
    }

    const updated = await Restaurant.findOneAndUpdate(
      { _id: oid },
      { $set: { paidUntil: params.input.periodEnd } },
      { returnDocument: "after", session },
    ).lean();

    await writePlatformAudit(
      {
        actorId: params.actorId,
        action: "PAYMENT_RECORDED",
        restaurantId: params.restaurantId,
        before: { paidUntil: restaurant.paidUntil },
        after: {
          utr: utrNormalized,
          amountPaise: params.input.amountPaise,
          paidOn: params.input.paidOn,
          periodEnd: params.input.periodEnd,
        },
        requestId: params.requestId,
      },
      session,
    );

    return {
      payment: {
        id: String(paymentDoc!._id),
        amountPaise: paymentDoc!.amountPaise,
        utr: paymentDoc!.utr,
        paidOn: paymentDoc!.paidOn,
        periodEnd: paymentDoc!.periodEnd,
      },
      paidUntil: updated?.paidUntil ?? params.input.periodEnd,
    };
  });

  invalidateTenantCache(domainsToInvalidate);
  return result;
}
