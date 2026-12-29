import { writeAuditLog } from "./audit";
import {
  ROLE_SESSION_TTL_MS,
  applyRoleSessionExpiry,
  getAuth,
  replaceCredentialHash,
  revokeAllUserSessions,
  verifyDummySecret,
  verifyUserCredential,
} from "./auth";
import {
  createAuthState,
  getAuthStateByUserId,
  getAuthStateByUsername,
  markSecretChanged,
  markSecretReset,
  recordFailedLogin,
  recordSuccessfulLogin,
} from "./authState";
import { AppError } from "./errors";
import { setSessionLoader, type AuthSession } from "./guard";
import type { AppRole } from "./routeRegistry";

const UNIFORM_LOGIN_ERROR = "Invalid phone number or credentials.";
const CUSTOMER_PIN_REGEX = /^\d{6}$/;

export async function loadSessionFromRequest(request: Request): Promise<AuthSession | null> {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;

  const auth = await getAuth();
  const result = await auth.api.getSession({ headers: request.headers });
  if (!result || !result.session || !result.user) return null;

  const expiresAt = new Date(result.session.expiresAt);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
    return null;
  }

  const state = await getAuthStateByUserId(result.user.id);
  if (!state || !state.active) return null;

  return {
    userId: state.authUserId,
    restaurantId: state.restaurantId ? String(state.restaurantId) : null,
    role: state.role,
    mustChangeSecret: Boolean(state.mustChangeSecret),
  };
}

// Wire Better Auth loader into guard pipeline automatically.
setSessionLoader(loadSessionFromRequest);

export function validateSecretForRole(role: AppRole, secret: string): void {
  if (role === "customer") {
    if (!CUSTOMER_PIN_REGEX.test(secret)) {
      throw new AppError("VALIDATION", "Customer PIN must be exactly 6 digits.");
    }
    return;
  }
  if (secret.length < 10 || secret.length > 128) {
    throw new AppError("VALIDATION", "Password must be at least 10 characters.");
  }
}

function getSetCookiesWithRoleTtl(headers: Headers, role: AppRole): string[] {
  const maxAgeSeconds = Math.floor(ROLE_SESSION_TTL_MS[role] / 1000);
  const rawList =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : (() => {
          const single = headers.get("set-cookie");
          return single ? [single] : [];
        })();

  return rawList.map((cookie) => {
    if (/max-age=\d+/i.test(cookie)) {
      return cookie.replace(/max-age=\d+/i, `Max-Age=${maxAgeSeconds}`);
    }
    return `${cookie}; Max-Age=${maxAgeSeconds}`;
  });
}

function isTransientCatalogConflict(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: number; message?: string; body?: { message?: string }; cause?: unknown };
  if (e.code === 112) return true;
  if (typeof e.message === "string" && /catalog changes|WriteConflict|Failed to create user/i.test(e.message)) {
    return true;
  }
  if (typeof e.body?.message === "string" && /Failed to create user/i.test(e.body.message)) {
    return true;
  }
  return e.cause ? isTransientCatalogConflict(e.cause) : false;
}

export async function provisionUserAccount(params: {
  username: string;
  name: string;
  phoneE164: string;
  restaurantId: string | null;
  role: AppRole;
  secret: string;
  mustChangeSecret: boolean;
}): Promise<{ authUserId: string }> {
  validateSecretForRole(params.role, params.secret);
  const auth = await getAuth();
  let created: Awaited<ReturnType<typeof auth.api.signUpEmail>> | null = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      created = await auth.api.signUpEmail({
        body: {
          name: params.name,
          email: `${params.username}@users.invalid`,
          password: params.secret,
          username: params.username,
        },
      });
      break;
    } catch (err) {
      if (attempt < 4 && isTransientCatalogConflict(err)) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 60));
        continue;
      }
      throw err;
    }
  }
  if (!created) throw new Error("Failed to provision user account");

  await createAuthState({
    username: params.username,
    restaurantId: params.restaurantId,
    role: params.role,
    authUserId: created.user.id,
    name: params.name,
    phone: params.phoneE164,
    mustChangeSecret: params.mustChangeSecret,
  });

  return { authUserId: created.user.id };
}

export async function loginWithUsername(params: {
  username: string;
  secret: string;
  allowedRoles: readonly AppRole[];
  restaurantIdForAudit: string | null;
  requestId: string;
  now?: Date;
}): Promise<{
  userId: string;
  role: AppRole;
  name: string;
  mustChangeSecret: boolean;
  setCookies: string[];
}> {
  const now = params.now ?? new Date();
  const state = await getAuthStateByUsername(params.username);

  if (!state || !state.active || !params.allowedRoles.includes(state.role)) {
    await verifyDummySecret(params.secret);
    if (params.restaurantIdForAudit) {
      await writeAuditLog({
        restaurantId: params.restaurantIdForAudit,
        actorId: "anonymous",
        role: "anonymous",
        action: "AUTH_LOGIN_FAILED",
        targetId: state?.authUserId ?? null,
        after: { reason: "unknown_or_inactive" },
        requestId: params.requestId,
        at: now,
      });
    }
    throw new AppError("UNAUTHENTICATED", UNIFORM_LOGIN_ERROR);
  }

  // Enforce active lockout before verifying secret.
  if (state.lockedUntil && new Date(state.lockedUntil).getTime() > now.getTime()) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((new Date(state.lockedUntil).getTime() - now.getTime()) / 1000),
    );
    if (state.restaurantId) {
      await writeAuditLog({
        restaurantId: String(state.restaurantId),
        actorId: state.authUserId,
        role: state.role,
        action: "AUTH_LOGIN_LOCKED",
        targetId: state.authUserId,
        after: { retryAfterSeconds },
        requestId: params.requestId,
        at: now,
      });
    }
    throw new AppError(
      "LOCKED",
      "Account temporarily locked due to too many failed attempts.",
      { retryAfterSeconds },
    );
  }

  const valid = await verifyUserCredential(state.authUserId, params.secret);
  if (!valid) {
    const lockInfo = await recordFailedLogin(params.username, now);
    if (state.restaurantId) {
      await writeAuditLog({
        restaurantId: String(state.restaurantId),
        actorId: state.authUserId,
        role: state.role,
        action: lockInfo.lockedNow ? "AUTH_LOCKOUT" : "AUTH_LOGIN_FAILED",
        targetId: state.authUserId,
        after: lockInfo.lockedNow
          ? { lockDurationSeconds: lockInfo.lockDurationSeconds }
          : { reason: "invalid_secret" },
        requestId: params.requestId,
        at: now,
      });
    }
    if (lockInfo.lockedNow) {
      throw new AppError(
        "LOCKED",
        "Account temporarily locked due to too many failed attempts.",
        { retryAfterSeconds: lockInfo.lockDurationSeconds },
      );
    }
    throw new AppError("UNAUTHENTICATED", UNIFORM_LOGIN_ERROR);
  }

  // Check 72 h temporary secret expiry AFTER verifying the secret (never leaks expiry to attackers).
  if (
    state.mustChangeSecret &&
    state.tempSecretExpiresAt &&
    new Date(state.tempSecretExpiresAt).getTime() <= now.getTime()
  ) {
    if (state.restaurantId) {
      await writeAuditLog({
        restaurantId: String(state.restaurantId),
        actorId: state.authUserId,
        role: state.role,
        action: "AUTH_TEMP_SECRET_EXPIRED",
        targetId: state.authUserId,
        requestId: params.requestId,
        at: now,
      });
    }
    throw new AppError(
      "FORBIDDEN",
      "Your temporary PIN or password has expired. Please ask the restaurant owner for a reset.",
    );
  }

  const auth = await getAuth();
  const signInRes = await auth.api.signInUsername({
    body: { username: params.username, password: params.secret },
    returnHeaders: true,
  });

  await applyRoleSessionExpiry(signInRes.response.token, state.role);
  await recordSuccessfulLogin(state.authUserId);

  return {
    userId: state.authUserId,
    role: state.role,
    name: state.name,
    mustChangeSecret: Boolean(state.mustChangeSecret),
    setCookies: getSetCookiesWithRoleTtl(signInRes.headers, state.role),
  };
}

export async function changeOwnSecret(params: {
  userId: string;
  restaurantId: string | null;
  role: AppRole;
  currentSecret: string;
  newSecret: string;
  requestId: string;
}): Promise<void> {
  validateSecretForRole(params.role, params.newSecret);
  if (params.currentSecret === params.newSecret) {
    throw new AppError("VALIDATION", "New PIN or password must be different from the current one.");
  }

  const ok = await verifyUserCredential(params.userId, params.currentSecret);
  if (!ok) {
    throw new AppError("UNAUTHENTICATED", "Current PIN or password is incorrect.");
  }

  await replaceCredentialHash(params.userId, params.newSecret);
  await markSecretChanged(params.userId);
  await revokeAllUserSessions(params.userId);

  if (params.restaurantId) {
    await writeAuditLog({
      restaurantId: params.restaurantId,
      actorId: params.userId,
      role: params.role,
      action: "AUTH_SECRET_CHANGED",
      targetId: params.userId,
      requestId: params.requestId,
    });
  }
}

export async function resetUserSecret(params: {
  targetUserId: string;
  targetRole: AppRole;
  newSecret: string;
  actorId: string;
  actorRole: AppRole;
  restaurantId: string;
  requestId: string;
}): Promise<void> {
  validateSecretForRole(params.targetRole, params.newSecret);
  await replaceCredentialHash(params.targetUserId, params.newSecret);
  await markSecretReset(params.targetUserId);
  await revokeAllUserSessions(params.targetUserId);

  await writeAuditLog({
    restaurantId: params.restaurantId,
    actorId: params.actorId,
    role: params.actorRole,
    action: params.targetRole === "customer" ? "CUSTOMER_PIN_RESET" : "STAFF_PASSWORD_RESET",
    targetId: params.targetUserId,
    requestId: params.requestId,
  });
}

export async function logoutCurrentSession(request: Request): Promise<string[]> {
  const auth = await getAuth();
  const current = await auth.api.getSession({ headers: request.headers });
  if (current?.session?.token) {
    await revokeAllUserSessions(current.user.id);
  }
  try {
    const res = await auth.api.signOut({ headers: request.headers, returnHeaders: true });
    return typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  } catch {
    return [];
  }
}
