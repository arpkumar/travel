import type {
  BusService,
  CharterFareBreakdown,
  CharterStatusEntry,
  FreeDateCalendarItem,
  RouteDirection,
  SeatFareBreakdown,
  SplitMember,
  SplitMode,
} from '../types/travel';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function parseIsoDateUtc(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

export function formatIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const dt = parseIsoDateUtc(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDateUtc(dt);
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildCharterKey(busId: string, travelDate: string): string {
  return `${busId}_${travelDate}`;
}

export function buildScheduleId(busId: string, travelDate: string, direction: RouteDirection = 'up'): string {
  return `${busId}_${travelDate}_${direction}`;
}

/**
 * Checks whether a bus is chartered for whole-bus personal use on a given date.
 * If true, the bus does NOT run on the Bihiya Chaurasta ⇄ Nauranga route on that date.
 */
export function isBusCharteredOnDate(
  busId: string,
  travelDate: string,
  charterMap: Record<string, CharterStatusEntry>,
): boolean {
  return Boolean(charterMap[buildCharterKey(busId, travelDate)]);
}

/**
 * Builds the upcoming Free-Date availability calendar across all 3 buses.
 * "Free" means the bus has no personal/wedding whole-bus booking on that date
 * and is available to be reserved for full-day personal use (or runs its regular route).
 */
export function getFreeDateCalendar(
  startIso: string,
  buses: Pick<BusService, 'id'>[],
  charterMap: Record<string, CharterStatusEntry>,
  count = 14,
): FreeDateCalendarItem[] {
  const items: FreeDateCalendarItem[] = [];
  for (let i = 0; i < count; i++) {
    const isoDate = addDaysIso(startIso, i);
    const dt = parseIsoDateUtc(isoDate);
    const freeBusIds: string[] = [];
    const bookedBusIds: string[] = [];

    for (const bus of buses) {
      if (isBusCharteredOnDate(bus.id, isoDate, charterMap)) {
        bookedBusIds.push(bus.id);
      } else {
        freeBusIds.push(bus.id);
      }
    }

    items.push({
      isoDate,
      dayShort: DAY_NAMES[dt.getUTCDay()],
      dateNum: dt.getUTCDate(),
      monthShort: MONTH_NAMES[dt.getUTCMonth()],
      freeBusIds,
      bookedBusIds,
      freeCount: freeBusIds.length,
      totalBuses: buses.length,
    });
  }
  return items;
}

/**
 * Regular Up-Down route seat fare calculation (Bihiya Chaurasta ⇄ Nauranga).
 * No ₹0 free travel — standard per-seat fare + 5% GST.
 */
export function calculateSeatFareBreakdown(seatFares: number[]): SeatFareBreakdown {
  const seatCount = seatFares.length;
  const baseFare = seatFares.reduce((sum, f) => sum + Math.max(0, Math.round(f)), 0);
  const taxes = baseFare > 0 ? Math.round(baseFare * 0.05) : 0;
  const totalPayable = baseFare + taxes;
  return {
    seatCount,
    baseFare,
    taxes,
    totalPayable,
  };
}

/**
 * Whole-bus personal / wedding charter fare calculation.
 * Largest bus = ₹10,000 / day; Standard buses = ₹6,000 / day (all-inclusive transparent daily rate).
 */
export function calculateWholeBusCharterFare(bus: Pick<BusService, 'id' | 'name' | 'charterPricePerDay'>, days = 1): CharterFareBreakdown {
  const safeDays = Math.max(1, Math.min(7, Math.round(days)));
  const dailyRate = Math.max(0, Math.round(bus.charterPricePerDay));
  return {
    busId: bus.id,
    busName: bus.name,
    days: safeDays,
    dailyRate,
    totalPayable: dailyRate * safeDays,
  };
}

export interface BudgetSplitResult {
  members: SplitMember[];
  totalBudget: number;
  allocatedTotal: number;
  isValid: boolean;
  validationMessage: string | null;
}

export function calculateBudgetSplit(
  totalBudget: number,
  members: SplitMember[],
  mode: SplitMode,
): BudgetSplitResult {
  const cleanTotal = Math.max(0, Math.round(totalBudget));
  if (members.length === 0) {
    return {
      members: [],
      totalBudget: cleanTotal,
      allocatedTotal: 0,
      isValid: false,
      validationMessage: 'Add at least one traveler to split the budget.',
    };
  }

  if (mode === 'equal') {
    const base = Math.floor(cleanTotal / members.length);
    const remainder = cleanTotal - base * members.length;
    const pctBase = Number((100 / members.length).toFixed(1));
    const nextMembers = members.map((m, idx) => {
      const share = base + (idx < remainder ? 1 : 0);
      return {
        ...m,
        percentage: pctBase,
        exactAmount: share,
        computedShare: share,
        paymentStatus: cleanTotal > 0 && m.paidAmount >= share ? ('paid' as const) : ('pending' as const),
      };
    });
    return {
      members: nextMembers,
      totalBudget: cleanTotal,
      allocatedTotal: cleanTotal,
      isValid: true,
      validationMessage: null,
    };
  }

  if (mode === 'percentage') {
    const pctSum = members.reduce((s, m) => s + (Number.isFinite(m.percentage) ? m.percentage : 0), 0);
    const roundedPctSum = Math.round(pctSum * 10) / 10;
    const isValid = Math.abs(roundedPctSum - 100) <= 0.1;

    let running = 0;
    const nextMembers = members.map((m, idx) => {
      const rawShare =
        idx === members.length - 1 && isValid
          ? Math.max(0, cleanTotal - running)
          : Math.round((cleanTotal * Math.max(0, m.percentage)) / 100);
      running += rawShare;
      return {
        ...m,
        exactAmount: rawShare,
        computedShare: rawShare,
        paymentStatus: cleanTotal > 0 && m.paidAmount >= rawShare && rawShare > 0 ? ('paid' as const) : ('pending' as const),
      };
    });

    return {
      members: nextMembers,
      totalBudget: cleanTotal,
      allocatedTotal: nextMembers.reduce((s, m) => s + m.computedShare, 0),
      isValid,
      validationMessage: isValid
        ? null
        : `Percentages currently sum to ${roundedPctSum}%. Adjust shares to equal 100%.`,
    };
  }

  // Exact rupee split
  const nextMembers = members.map((m) => {
    const share = Math.max(0, Math.round(Number.isFinite(m.exactAmount) ? m.exactAmount : 0));
    const pct = cleanTotal > 0 ? Number(((share / cleanTotal) * 100).toFixed(1)) : 0;
    return {
      ...m,
      percentage: pct,
      exactAmount: share,
      computedShare: share,
      paymentStatus: cleanTotal > 0 && m.paidAmount >= share && share > 0 ? ('paid' as const) : ('pending' as const),
    };
  });
  const allocatedTotal = nextMembers.reduce((s, m) => s + m.computedShare, 0);
  const diff = cleanTotal - allocatedTotal;
  const isValid = diff === 0;

  return {
    members: nextMembers,
    totalBudget: cleanTotal,
    allocatedTotal,
    isValid,
    validationMessage: isValid
      ? null
      : diff > 0
        ? `₹${diff.toLocaleString('en-IN')} remaining to assign across group members.`
        : `Assigned shares exceed the total budget by ₹${Math.abs(diff).toLocaleString('en-IN')}.`,
  };
}

export function validateLuhn(cardNumber: string): boolean {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardNetwork(cardNumber: string): string {
  const digits = cardNumber.replace(/\D/g, '');
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

export function maskCardNumber(cardNumber: string): string {
  const digits = cardNumber.replace(/\D/g, '');
  const last4 = digits.slice(-4).padStart(4, '0');
  return `${detectCardNetwork(digits)} •••• ${last4}`;
}

export function validateUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(upiId.trim());
}

export function validatePassengerDetails(input: {
  name: string;
  email: string;
  phone: string;
}): { valid: boolean; errors: Partial<Record<'name' | 'email' | 'phone', string>> } {
  const errors: Partial<Record<'name' | 'email' | 'phone', string>> = {};
  const name = input.name.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();

  if (name.length < 2 || name.length > 80) {
    errors.name = 'Enter the booking contact name (2–80 characters).';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    errors.email = 'Enter a valid email address for your receipt.';
  }
  if (!/^[+\d\s\-()]{7,20}$/.test(phone) || phone.replace(/\D/g, '').length < 10) {
    errors.phone = 'Enter a valid 10-digit mobile number.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
