/**
 * An onah is one night or one day of a halachic day.
 * The halachic day N begins at sunset of civil day N-1 and ends at sunset of civil day N:
 * its night runs sunset(N-1) to sunrise(N), its day runs sunrise(N) to sunset(N).
 *
 * An onah index orders all of them on one line: night of N = 2N, day of N = 2N + 1.
 */
import { minutesFromTime } from './civil.ts';
import { POLICY } from './policy.ts';
import { sunrise, sunset, type GeoLocation, type LocalMoment } from './sun.ts';

export type OnahPart = 'night' | 'day';
export type OnahIndex = number;

export const onahIndex = (day: number, part: OnahPart): OnahIndex => day * 2 + (part === 'day' ? 1 : 0);
export const onahDay = (index: OnahIndex): number => Math.floor(index / 2);
export const onahPart = (index: OnahIndex): OnahPart => (((index % 2) + 2) % 2 === 1 ? 'day' : 'night');

/** The onah that contains a wall-clock time on a civil date in a place. */
export function onahOfTime(civilDay: number, time: string, location: GeoLocation): OnahIndex {
  const at = minutesFromTime(time);
  const reached = (boundary: LocalMoment): boolean => {
    // A boundary can fall past midnight on the wall clock, so compare day and minute together.
    const distance = (civilDay - boundary.day) * 1440 + at - boundary.minutes;
    return POLICY.boundaryMinuteStartsNextOnah.value ? distance >= 0 : distance > 0;
  };
  // Far north the daytime can end after midnight, or begin before it.
  if (at < 180 && !reached(sunset(civilDay - 1, location))) return onahIndex(civilDay - 1, 'day');
  if (at >= 1260 && reached(sunrise(civilDay + 1, location))) return onahIndex(civilDay + 1, 'day');
  if (reached(sunset(civilDay, location))) return onahIndex(civilDay + 1, 'night');
  if (reached(sunrise(civilDay, location))) return onahIndex(civilDay, 'day');
  return onahIndex(civilDay, 'night');
}

export function onahStart(index: OnahIndex, location: GeoLocation): LocalMoment {
  const day = onahDay(index);
  return onahPart(index) === 'night' ? sunset(day - 1, location) : sunrise(day, location);
}

export function onahEnd(index: OnahIndex, location: GeoLocation): LocalMoment {
  return onahStart(index + 1, location);
}
