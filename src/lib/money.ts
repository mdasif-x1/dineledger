// Pure integer-paise money utilities (no float drift, PRD §4.4 & TRD §7).

const RUPEE_INPUT_REGEX = /^\d+(?:\.\d{1,2})?$/;

const inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function assertIntegerPaise(paise: number, label = "amount"): number {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`${label} must be a safe integer in paise`);
  }
  return paise;
}

/**
 * Parses a human rupee string (e.g. "₹1,250.50", "240") into integer paise.
 * Returns null for invalid, negative, zero (when disallowZero), or >2 decimal values.
 */
export function parseRupeesToPaise(
  raw: string,
  options: { allowZero?: boolean } = {},
): number | null {
  const cleaned = raw.trim().replace(/₹/g, "").replace(/,/g, "").replace(/\s+/g, "");
  if (!RUPEE_INPUT_REGEX.test(cleaned)) return null;

  const [wholePart = "0", fracPart = ""] = cleaned.split(".");
  const whole = Number(wholePart);
  const frac = Number(fracPart.padEnd(2, "0"));
  const paise = whole * 100 + frac;

  if (!Number.isSafeInteger(paise)) return null;
  if (!options.allowZero && paise === 0) return null;
  return paise;
}

/** Formats integer paise in Indian grouping without ".00" noise on whole rupees. */
export function formatInr(paise: number): string {
  assertIntegerPaise(paise, "paise");
  const rupees = paise / 100;
  return paise % 100 === 0
    ? inrWholeFormatter.format(rupees)
    : inrDecimalFormatter.format(rupees);
}

export interface RewardCalcInput {
  spendPaise: number;
  rateBps: number; // 600 = 6%
  floorPaise: number; // 0 = off
  capPaise: number; // >= 0
}

/**
 * PRD §4.4 formula:
 * spend * rate, rounded down to a whole rupee, raised to floor if set, capped at cap.
 */
export function computeRewardPaise(input: RewardCalcInput): number {
  const { spendPaise, rateBps, floorPaise, capPaise } = input;
  assertIntegerPaise(spendPaise, "spendPaise");
  assertIntegerPaise(floorPaise, "floorPaise");
  assertIntegerPaise(capPaise, "capPaise");
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 2000) {
    throw new RangeError("rateBps must be an integer between 0 and 2000 (0% to 20%)");
  }
  if (spendPaise < 0 || floorPaise < 0 || capPaise < 0) {
    throw new RangeError("reward inputs cannot be negative");
  }
  if (capPaise === 0) return 0;

  const rawWholeRupees = Math.floor((spendPaise * rateBps) / 1_000_000);
  let rewardPaise = rawWholeRupees * 100;

  if (floorPaise > 0 && rewardPaise < floorPaise) {
    rewardPaise = floorPaise;
  }
  if (rewardPaise > capPaise) {
    rewardPaise = capPaise;
  }
  return rewardPaise;
}
