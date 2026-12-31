/** Shabbat and festivals, for reminders only: when the phone should stay quiet. Nothing here is a ruling. */
import {
  holidaysOn, instantFromLocal, localMoment, NoSunTimesError, sunset, weekdayOfDay, type GeoLocation, type HolidayPlace,
} from '../../engine/src/index.ts';

const MINUTE = 60_000;
/** Quiet from this long before sunset, so that nothing comes after candle lighting. */
const QUIET_BEFORE_SUNSET = 60 * MINUTE;
/** And until this long after the sunset that ends the day. A wide margin, not the time the day goes out. */
const QUIET_AFTER_SUNSET = 75 * MINUTE;
const SATURDAY = 6;
const NOON = 12 * 60;

export const isRestDay = (day: number, place: HolidayPlace): boolean =>
  weekdayOfDay(day) === SATURDAY || holidaysOn(day, place).some((h) => h.yomTov);

/** The quiet time around one day of rest. Where the sun does not set, the civil day itself. */
function quietTime(day: number, here: GeoLocation): { from: number; to: number } {
  try {
    return { from: sunset(day - 1, here).instant - QUIET_BEFORE_SUNSET, to: sunset(day, here).instant + QUIET_AFTER_SUNSET };
  } catch (e) {
    if (!(e instanceof NoSunTimesError)) throw e;
    return { from: instantFromLocal(day, 0, here.tz), to: instantFromLocal(day + 1, 0, here.tz) };
  }
}

export interface Eve {
  /** The civil day before the rest begins: a Friday, or the eve of a festival. */
  day: number;
  /** Midday of that day. */
  noon: number;
  /** The last quarter of an hour that is still before the quiet time. */
  last: number;
}

/** The day before the Shabbat or festival that this instant falls in, or null when it does not fall in one. */
export function eveOf(instant: number, here: GeoLocation, place: HolidayPlace): Eve | null {
  const today = localMoment(instant, here.tz).day;
  const within = [today, today + 1, today - 1].find((day) => {
    if (!isRestDay(day, place)) return false;
    const quiet = quietTime(day, here);
    return instant >= quiet.from && instant < quiet.to;
  });
  if (within === undefined) return null;
  let first = within;
  while (isRestDay(first - 1, place)) first--;
  const from = quietTime(first, here).from;
  const last = from - 15 * MINUTE;
  // In a far northern winter the sun sets soon after midday.
  return { day: first - 1, noon: Math.min(instantFromLocal(first - 1, NOON, here.tz), last), last };
}
