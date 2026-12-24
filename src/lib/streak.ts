import { STREAK } from "../config";

const DAY = 86_400;

/** Days sealed as a fraction, never negative. */
export function daysSealed(sealedAt: number, now: number): number {
  return Math.max(0, (now - sealedAt) / DAY);
}

/** The time part: 1.0x on day 0, rising in a straight line to 3.0x at day 90, then flat. */
export function streakFactor(days: number): number {
  const counted = Math.min(Math.max(days, 0), STREAK.capDays);
  return 1 + ((STREAK.maxFactor - 1) * counted) / STREAK.capDays;
}

/** tierBase * (1 + 2 * min(daysSealed, 90) / 90) */
export function packWeight(tierBase: number, days: number): number {
  return tierBase * streakFactor(days);
}
