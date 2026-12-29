import crypto from "node:crypto";

// Unambiguous alphabet: excludes 0/O/1/I/L to prevent misreading over counter or phone (TRD §8).
const REDEEM_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const PASSWORD_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ";

export function generateTemporaryPin(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

export function generateTemporaryPassword(length = 12): string {
  if (length < 10) {
    throw new RangeError("Temporary staff/owner/admin password must be at least 10 characters (TRD §5)");
  }
  let out = "";
  for (let i = 0; i < length; i++) {
    out += PASSWORD_ALPHABET[crypto.randomInt(0, PASSWORD_ALPHABET.length)];
  }
  return out;
}

export function generateRedeemCode(length = 6): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += REDEEM_ALPHABET[crypto.randomInt(0, REDEEM_ALPHABET.length)];
  }
  return out;
}

/** Deterministic SHA-256 hash of a JSON payload (sorted keys) for idempotency checks. */
export function canonicalRequestHash(payload: unknown): string {
  const canonical = stableStringify(payload);
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined || typeof value !== "object") {
    return JSON.stringify(value ?? null);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}
