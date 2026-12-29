// Pure Indian phone normalization, masking, and WhatsApp link helpers (TRD §5–§7).

const INDIAN_MOBILE_10 = /^[6-9]\d{9}$/;

export interface NormalizedPhone {
  e164: string; // "+91XXXXXXXXXX"
  phone10: string; // "XXXXXXXXXX"
}

export function normalizeIndianPhone(raw: string): NormalizedPhone | null {
  const digits = raw.replace(/\D/g, "");
  let phone10 = "";

  if (digits.length === 10) {
    phone10 = digits;
  } else if (digits.length === 11 && digits.startsWith("0")) {
    phone10 = digits.slice(1);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    phone10 = digits.slice(2);
  } else {
    return null;
  }

  if (!INDIAN_MOBILE_10.test(phone10)) return null;
  return { e164: `+91${phone10}`, phone10 };
}

/** Masks phone digits for application logs so personal numbers never appear in full (TRD §6). */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  const tail = digits.slice(-4);
  return phone.startsWith("+91") ? `+91XXXXXX${tail}` : `XXXXXX${tail}`;
}

export function buildWaLink(e164: string, message: string): string {
  const waDigits = e164.replace(/\D/g, "");
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${waDigits}?text=${encoded}`;
}
