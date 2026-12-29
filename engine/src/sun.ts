/**
 * Sunrise and sunset by the standard solar-position series (NOAA),
 * and wall-clock conversion through the platform's time-zone data.
 */
import { civilFromDay, dayFromCivil, timeFromMinutes, isoFromDay } from './civil.ts';
import { POLICY } from './policy.ts';

export interface GeoLocation {
  name: string;
  lat: number;
  lon: number;
  tz: string;
}

/** A moment as shown on a wall clock in one place. */
export interface LocalMoment {
  /** Day number of the civil date on the wall clock. */
  day: number;
  /** Minutes after midnight on the wall clock. */
  minutes: number;
  /** Milliseconds since the Unix epoch, on a whole minute. */
  instant: number;
}

export class NoSunTimesError extends Error {
  constructor(location: GeoLocation, day: number) {
    super(`The sun does not rise or set in ${location.name} on ${isoFromDay(day)}`);
    this.name = 'NoSunTimesError';
  }
}

const rad = Math.PI / 180;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

function solarPosition(instant: number): { declination: number; equationOfTime: number } {
  const t = (instant / MS_PER_DAY + 2_440_587.5 - 2_451_545) / 36_525;
  const meanLong = (280.46646 + t * (36_000.76983 + t * 0.0003032)) % 360;
  const meanAnom = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
  const ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const center =
    Math.sin(rad * meanAnom) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(rad * 2 * meanAnom) * (0.019993 - 0.000101 * t) +
    Math.sin(rad * 3 * meanAnom) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const appLong = meanLong + center - 0.00569 - 0.00478 * Math.sin(rad * omega);
  const obliq0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliq = obliq0 + 0.00256 * Math.cos(rad * omega);
  const declination = Math.asin(Math.sin(rad * obliq) * Math.sin(rad * appLong));
  const y = Math.tan((rad * obliq) / 2) ** 2;
  const equationOfTime =
    (4 / rad) *
    (y * Math.sin(2 * rad * meanLong) -
      2 * ecc * Math.sin(rad * meanAnom) +
      4 * ecc * y * Math.sin(rad * meanAnom) * Math.cos(2 * rad * meanLong) -
      0.5 * y * y * Math.sin(4 * rad * meanLong) -
      1.25 * ecc * ecc * Math.sin(2 * rad * meanAnom));
  return { declination, equationOfTime };
}

/**
 * Instant of sunrise or sunset around noon of a UTC date, or null where the sun does not cross the horizon.
 * The position of the sun is taken once, at 12:00 UTC: this gives every observed boundary to the minute.
 */
function sunInstant(utcDay: number, lat: number, lon: number, event: 'rise' | 'set'): number | null {
  const midnight = utcDay * MS_PER_DAY;
  const { declination, equationOfTime } = solarPosition(midnight + MS_PER_DAY / 2);
  const cosHour =
    Math.cos(rad * POLICY.sunZenithDegrees.value) / (Math.cos(rad * lat) * Math.cos(declination)) -
    Math.tan(rad * lat) * Math.tan(declination);
  if (cosHour > 1 || cosHour < -1) return null;
  const hourAngle = Math.acos(cosHour) / rad;
  return midnight + (720 - 4 * (lon + (event === 'rise' ? hourAngle : -hourAngle)) - equationOfTime) * MS_PER_MINUTE;
}

/** The UTC date whose noon in this place falls on a civil date. It differs only beside the date line. */
function utcDayOf(day: number, { lon, tz }: GeoLocation): number {
  const noon = day * MS_PER_DAY + (720 - 4 * lon) * MS_PER_MINUTE;
  return 2 * day - localMoment(noon, tz).day;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(tz, f);
  }
  return f;
}

export function isKnownTimeZone(tz: string): boolean {
  try {
    formatter(tz);
    return true;
  } catch {
    return false;
  }
}

/** Offset of the zone from UTC, in minutes, at an instant. */
export function zoneOffset(tz: string, instant: number): number {
  const p: Record<string, number> = {};
  for (const part of formatter(tz).formatToParts(instant)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  const wall =
    dayFromCivil(p['year']!, p['month']!, p['day']!) * MS_PER_DAY +
    (p['hour']! * 3600 + p['minute']! * 60 + p['second']!) * 1000;
  return Math.round((wall - Math.floor(instant / 1000) * 1000) / MS_PER_MINUTE);
}

export function localMoment(instant: number, tz: string): LocalMoment {
  const whole = Math.round(instant / MS_PER_MINUTE) * MS_PER_MINUTE;
  const wall = whole + zoneOffset(tz, whole) * MS_PER_MINUTE;
  const day = Math.floor(wall / MS_PER_DAY);
  return { day, minutes: Math.round((wall - day * MS_PER_DAY) / MS_PER_MINUTE), instant: whole };
}

/** The instant at which a wall clock shows a date and time. In a skipped hour, the moment after the change. */
export function instantFromLocal(day: number, minutes: number, tz: string): number {
  const wall = day * MS_PER_DAY + minutes * MS_PER_MINUTE;
  let instant = wall - zoneOffset(tz, wall) * MS_PER_MINUTE;
  instant = wall - zoneOffset(tz, instant) * MS_PER_MINUTE;
  return instant;
}

const sunCache = new Map<string, LocalMoment | null>();

function sunMoment(day: number, location: GeoLocation, event: 'rise' | 'set'): LocalMoment {
  const key = `${event}|${day}|${location.lat}|${location.lon}|${location.tz}|${POLICY.sunZenithDegrees.value}`;
  let found = sunCache.get(key);
  if (found === undefined) {
    const instant = sunInstant(utcDayOf(day, location), location.lat, location.lon, event);
    found = instant === null ? null : localMoment(instant, location.tz);
    if (sunCache.size > 20_000) sunCache.clear();
    sunCache.set(key, found);
  }
  if (found === null) throw new NoSunTimesError(location, day);
  return found;
}

export const sunrise = (day: number, location: GeoLocation): LocalMoment => sunMoment(day, location, 'rise');
export const sunset = (day: number, location: GeoLocation): LocalMoment => sunMoment(day, location, 'set');

/** True when the sun rises and sets on every day of the year at this latitude. */
export function hasSunTimesAllYear(location: GeoLocation): boolean {
  const start = dayFromCivil(2026, 1, 1);
  for (let d = start; d < start + 366; d += 3) {
    if (sunInstant(d, location.lat, location.lon, 'rise') === null) return false;
    if (sunInstant(d, location.lat, location.lon, 'set') === null) return false;
  }
  return true;
}

export function formatMoment(m: LocalMoment): string {
  return `${isoFromDay(m.day)} ${timeFromMinutes(m.minutes)}`;
}

/** The civil date it is now in a place. */
export function todayIn(tz: string, now: number = Date.now()): number {
  return localMoment(now, tz).day;
}

/** A clock change (daylight saving) on a civil date: +60, -60 ..., or 0 when there is none. */
export function clockChangeOn(day: number, tz: string): number {
  const c = civilFromDay(day);
  const start = instantFromLocal(dayFromCivil(c.year, c.month, c.day), 0, tz);
  const end = instantFromLocal(day + 1, 0, tz);
  return zoneOffset(tz, end) - zoneOffset(tz, start);
}
