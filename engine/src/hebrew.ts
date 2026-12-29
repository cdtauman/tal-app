/**
 * Arithmetic Hebrew calendar.
 * Months are numbered from Nisan = 1. In a leap year Adar I = 12 and Adar II = 13;
 * in a regular year Adar = 12. The year number changes at Tishrei (7).
 */
import { weekdayOfDay } from './civil.ts';

export interface HebrewDate {
  year: number;
  month: number;
  day: number;
}

export const NISAN = 1;
export const IYAR = 2;
export const SIVAN = 3;
export const TAMMUZ = 4;
export const AV = 5;
export const ELUL = 6;
export const TISHREI = 7;
export const CHESHVAN = 8;
export const KISLEV = 9;
export const TEVET = 10;
export const SHEVAT = 11;
export const ADAR = 12;
export const ADAR_II = 13;

/** Day number (since 1970-01-01) of the day before 1 Tishrei of year 1. */
const EPOCH = -2_092_591;

const mod = (a: number, b: number): number => ((a % b) + b) % b;

export function isLeapYear(year: number): boolean {
  return mod(7 * year + 1, 19) < 7;
}

export function monthsInYear(year: number): number {
  return isLeapYear(year) ? 13 : 12;
}

const elapsedCache = new Map<number, number>();

/** Days from the epoch to 1 Tishrei of the year, after all four postponements. */
function elapsedDays(year: number): number {
  const cached = elapsedCache.get(year);
  if (cached !== undefined) return cached;
  const raw = (y: number): number => {
    const months = Math.floor((235 * y - 234) / 19);
    const parts = 12_084 + 13_753 * months;
    const day = 29 * months + Math.floor(parts / 25_920);
    return mod(3 * (day + 1), 7) < 3 ? day + 1 : day;
  };
  const prev = raw(year - 1);
  const cur = raw(year);
  const next = raw(year + 1);
  const correction = next - cur === 356 ? 2 : cur - prev === 382 ? 1 : 0;
  const result = cur + correction;
  elapsedCache.set(year, result);
  return result;
}

function newYear(year: number): number {
  return EPOCH + elapsedDays(year);
}

function daysInYear(year: number): number {
  return newYear(year + 1) - newYear(year);
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case NISAN:
    case SIVAN:
    case AV:
    case TISHREI:
    case SHEVAT:
      return 30;
    case CHESHVAN:
      return daysInYear(year) % 10 === 5 ? 30 : 29;
    case KISLEV:
      return daysInYear(year) % 10 === 3 ? 29 : 30;
    case ADAR:
      return isLeapYear(year) ? 30 : 29;
    default:
      return 29;
  }
}

/** Months from 1 Tishrei of year 1 to the first of a month. */
function monthIndex(year: number, month: number): number {
  const yearStart = Math.floor((235 * year - 234) / 19);
  return yearStart + (month >= TISHREI ? month - TISHREI : monthsInYear(year) - TISHREI + month);
}

/** Counts in calendar order: Adar I, Adar II and Nisan are consecutive months. */
export function addMonths(year: number, month: number, count: number): { year: number; month: number } {
  const index = monthIndex(year, month) + count;
  let y = Math.floor((index * 19) / 235) + 1;
  while (monthIndex(y, TISHREI) > index) y--;
  while (monthIndex(y + 1, TISHREI) <= index) y++;
  const m = TISHREI + index - monthIndex(y, TISHREI);
  return { year: y, month: m > monthsInYear(y) ? m - monthsInYear(y) : m };
}

export const nextMonth = (year: number, month: number): { year: number; month: number } => addMonths(year, month, 1);
export const previousMonth = (year: number, month: number): { year: number; month: number } => addMonths(year, month, -1);

export function dayFromHebrew(year: number, month: number, day: number): number {
  let at = newYear(year) + day;
  for (let y = year, m = TISHREI; m !== month; ) {
    at += daysInMonth(y, m);
    m = m === monthsInYear(y) ? NISAN : m + 1;
  }
  return at;
}

export function hebrewFromDay(dayNumber: number): HebrewDate {
  let year = Math.floor((dayNumber - EPOCH) / 365.2468) + 1;
  while (newYear(year) >= dayNumber) year--;
  while (newYear(year + 1) < dayNumber) year++;
  let month = TISHREI;
  let day = dayNumber - newYear(year);
  while (day > daysInMonth(year, month)) {
    day -= daysInMonth(year, month);
    month = month === monthsInYear(year) ? NISAN : month + 1;
  }
  return { year, month, day };
}

/** Whole months from one Hebrew month to a later one: 0 for the same month, -1 when it is not later. */
export const monthsBetween = (from: HebrewDate, to: HebrewDate): number =>
  Math.max(-1, monthIndex(to.year, to.month) - monthIndex(from.year, from.month));

/** The daytime on which the fast of 9 Av is observed (10 Av when the 9th is a Shabbat). */
export function tishaBeavObserved(year: number): number {
  const ninth = dayFromHebrew(year, AV, 9);
  return weekdayOfDay(ninth) === 6 ? ninth + 1 : ninth;
}
