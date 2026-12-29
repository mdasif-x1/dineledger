// All restaurant business dates and hours are evaluated in Asia/Kolkata (TRD §7).

export const BUSINESS_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function toShiftedIstDate(date: Date): Date {
  // Asia/Kolkata has no DST, so UTC+05:30 shifting yields deterministic calendar parts.
  return new Date(date.getTime() + IST_OFFSET_MS);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function getBusinessDate(date: Date = new Date()): string {
  const ist = toShiftedIstDate(date);
  return `${ist.getUTCFullYear()}-${pad2(ist.getUTCMonth() + 1)}-${pad2(ist.getUTCDate())}`;
}

export function getIstHour(date: Date = new Date()): number {
  return toShiftedIstDate(date).getUTCHours();
}

export function getIstMinutesSinceMidnight(date: Date = new Date()): number {
  const ist = toShiftedIstDate(date);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

/** 0 = Sunday ... 6 = Saturday in Asia/Kolkata. */
export function getIstDayOfWeek(date: Date = new Date()): number {
  return toShiftedIstDate(date).getUTCDay();
}

export function addDaysToBusinessDate(businessDate: string, days: number): string {
  if (!DATE_PATTERN.test(businessDate)) {
    throw new RangeError(`Invalid businessDate: ${businessDate}`);
  }
  const [y = 0, m = 1, d = 1] = businessDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export interface DateRange {
  from: string;
  to: string;
}

/**
 * Fair Month-over-Month comparison windows in IST:
 * Month-to-date (1st..today) vs same day count in previous month (clamped to prev month's end).
 */
export function getMomComparisonRanges(now: Date = new Date()): {
  current: DateRange;
  previous: DateRange;
} {
  const ist = toShiftedIstDate(now);
  const year = ist.getUTCFullYear();
  const monthIdx = ist.getUTCMonth();
  const day = ist.getUTCDate();

  const currentFrom = `${year}-${pad2(monthIdx + 1)}-01`;
  const currentTo = `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;

  const prevYear = monthIdx === 0 ? year - 1 : year;
  const prevMonthIdx = monthIdx === 0 ? 11 : monthIdx - 1;
  const prevMonthLastDay = new Date(Date.UTC(prevYear, prevMonthIdx + 1, 0)).getUTCDate();
  const prevToDay = Math.min(day, prevMonthLastDay);

  const previousFrom = `${prevYear}-${pad2(prevMonthIdx + 1)}-01`;
  const previousTo = `${prevYear}-${pad2(prevMonthIdx + 1)}-${pad2(prevToDay)}`;

  return {
    current: { from: currentFrom, to: currentTo },
    previous: { from: previousFrom, to: previousTo },
  };
}

export function isWithinOfferWindow(
  startsOn: string | undefined,
  endsOn: string | undefined,
  now: Date = new Date(),
): boolean {
  const today = getBusinessDate(now);
  if (startsOn && today < startsOn) return false;
  if (endsOn && today > endsOn) return false;
  return true;
}

export interface OpeningHour {
  day: number; // 0 = Sun .. 6 = Sat
  open: string; // "HH:MM"
  close: string; // "HH:MM" (may be <= open for overnight closing, e.g. 01:00)
  closed?: boolean;
}

function parseHhmm(hhmm: string): number | null {
  const m = HHMM_PATTERN.exec(hhmm);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export interface OpenStatus {
  isOpen: boolean;
  label: string;
}

export function getOpenStatus(hours: readonly OpeningHour[], now: Date = new Date()): OpenStatus {
  if (hours.length === 0) return { isOpen: false, label: "Hours not set" };

  const today = getIstDayOfWeek(now);
  const yesterday = (today + 6) % 7;
  const mins = getIstMinutesSinceMidnight(now);

  // Check overnight spillover from yesterday's shift (e.g. Fri 18:00 -> Sat 01:00).
  const prevEntry = hours.find((h) => h.day === yesterday && !h.closed);
  if (prevEntry) {
    const o = parseHhmm(prevEntry.open);
    const c = parseHhmm(prevEntry.close);
    if (o !== null && c !== null && c < o && mins < c) {
      return { isOpen: true, label: `Open now · until ${prevEntry.close}` };
    }
  }

  const todayEntry = hours.find((h) => h.day === today && !h.closed);
  if (todayEntry) {
    const o = parseHhmm(todayEntry.open);
    const c = parseHhmm(todayEntry.close);
    if (o !== null && c !== null) {
      const openNow = c < o ? mins >= o : mins >= o && mins < c;
      if (openNow) {
        return { isOpen: true, label: `Open now · until ${todayEntry.close}` };
      }
      if (mins < o) {
        return { isOpen: false, label: `Closed · opens ${todayEntry.open}` };
      }
    }
  }

  return { isOpen: false, label: "Closed now" };
}
