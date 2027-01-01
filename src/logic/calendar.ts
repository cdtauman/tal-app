/** What the month grid shows: days, words, holidays and coloured bands. No texts and no layout here. */
import {
  civilFromDay, clockChangeOn, dayFromCivil, dayFromHebrew, dayFromIso, daysInMonth, hebrewFromDay, holidaysOn,
  instantFromLocal, localMoment, minutesFromTime, nextMonth, NoSunTimesError, onahIndex, onahOfTime, onahTimes, previousMonth, sunrise, sunset,
  timeFromMinutes, todayIn, weekdayOfDay,
  type EngineResult, type ExpectedOnah, type GeoLocation, type Holiday, type HolidayPlace, type LocalMoment, type OnahIndex,
} from '../../engine/src/index.ts';
import type { AppData, CustomOnah, PartOfDay, Settings } from '../core/model.ts';

export interface MonthRef {
  calendar: 'civil' | 'hebrew';
  year: number;
  month: number;
}

export function monthOfDay(day: number, calendar: MonthRef['calendar']): MonthRef {
  const { year, month } = calendar === 'civil' ? civilFromDay(day) : hebrewFromDay(day);
  return { calendar, year, month };
}

export function shiftMonth(ref: MonthRef, by: 1 | -1): MonthRef {
  if (ref.calendar === 'hebrew') {
    return { calendar: 'hebrew', ...(by === 1 ? nextMonth(ref.year, ref.month) : previousMonth(ref.year, ref.month)) };
  }
  const index = ref.year * 12 + ref.month - 1 + by;
  return { calendar: 'civil', year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** First and last day of the month. */
export function monthRange(ref: MonthRef): { first: number; last: number } {
  if (ref.calendar === 'hebrew') {
    const first = dayFromHebrew(ref.year, ref.month, 1);
    return { first, last: first + daysInMonth(ref.year, ref.month) - 1 };
  }
  const next = shiftMonth(ref, 1);
  return { first: dayFromCivil(ref.year, ref.month, 1), last: dayFromCivil(next.year, next.month, 1) - 1 };
}

/** Weeks from Sunday to Saturday that cover the month. */
export function monthWeeks(ref: MonthRef): number[][] {
  const { first, last } = monthRange(ref);
  const weeks: number[][] = [];
  for (let day = first - weekdayOfDay(first); day <= last; day += 7) weeks.push([0, 1, 2, 3, 4, 5, 6].map((i) => day + i));
  return weeks;
}

/** Months of the other calendar that this month touches. */
export function coveredMonths(ref: MonthRef): MonthRef[] {
  const { first, last } = monthRange(ref);
  const other = ref.calendar === 'civil' ? 'hebrew' : 'civil';
  const out = [monthOfDay(first, other)];
  for (let day = first + 1; day <= last; day++) {
    const m = monthOfDay(day, other);
    if (m.month !== out[out.length - 1]!.month) out.push(m);
  }
  return out;
}

export function holidayPlace(settings: Settings): HolidayPlace {
  if (settings.holidays !== 'auto') return settings.holidays;
  return settings.location.tz === 'Asia/Jerusalem' ? 'israel' : 'diaspora';
}

/** Onot that follow each other without a gap, or overlap, are one time from its beginning to its end. */
export interface Separation {
  from: LocalMoment;
  to: LocalMoment;
  first: OnahIndex;
  last: OnahIndex;
  onot: ExpectedOnah[];
}

export function separations(onot: readonly ExpectedOnah[]): Separation[] {
  const out: Separation[] = [];
  for (const o of [...onot].sort((a, b) => a.first - b.first || a.last - b.last)) {
    const open = out[out.length - 1];
    if (!open || o.first > open.last + 1) out.push({ from: o.from, to: o.to, first: o.first, last: o.last, onot: [o] });
    else {
      open.onot.push(o);
      if (o.last > open.last) Object.assign(open, { last: o.last, to: o.to });
    }
  }
  return out;
}

export type BandKind = 'niddah' | 'clean' | 'separation' | 'custom';

export interface Band {
  kind: BandKind;
  /** Position in days: 20700.5 is noon of day 20700. */
  start: number;
  end: number;
  separation?: Separation;
  custom?: CustomOnah;
  /** No hefsek was recorded yet: it is drawn up to today, and its end is not known. */
  ongoing?: boolean;
}

const position = (m: { day: number; minutes: number }): number => m.day + m.minutes / 1440;

/** The place whose sunset and sunrise apply to what is recorded; before any record, the place in settings. */
export const activeLocation = (data: AppData): GeoLocation =>
  data.cycles[data.cycles.length - 1]?.location ?? data.settings.location;

/** Today by the clock of that place, not of the phone. */
export const todayHere = (data: AppData): number => todayIn(activeLocation(data).tz);
export const nowHere = (data: AppData): LocalMoment => localMoment(Date.now(), activeLocation(data).tz);

export function customOnahTimes(o: CustomOnah, location: GeoLocation) {
  return onahTimes(dayFromIso(o.date), o.part, location);
}

/** The beginning of a part of the civil day on the clock of a place, or null where the sun gives that date no such part. */
export function startOfPart(part: PartOfDay, day: number, location: GeoLocation): string | null {
  const edge = part === 'day' ? sunrise(day, location) : part === 'afterSunset' ? sunset(day, location) : null;
  if (edge && (edge.day !== day || edge.minutes >= 1439)) return null;
  // One minute in, so that it does not depend on which onah the boundary itself belongs to.
  const time = edge ? timeFromMinutes(edge.minutes + 1) : '00:00';
  const meant = onahIndex(part === 'afterSunset' ? day + 1 : day, part === 'day' ? 'day' : 'night');
  return onahOfTime(day, time, location) === meant ? time : null;
}

/** Every band, for the whole history. The month view keeps the ones it needs. */
export function allBands(data: AppData, result: EngineResult, today: number): Band[] {
  const out: Band[] = [];
  const place = activeLocation(data);
  result.cycles.forEach((c, i) => {
    const started = dayFromIso(c.sighting.date) + minutesFromTime(c.sighting.time) / 1440;
    const next = result.cycles[i + 1];
    if (c.hefsekDay === undefined) {
      const until = next ? next.day : Math.max(today + 1, Math.floor(started) + 1);
      out.push({ kind: 'niddah', start: started, end: until, ...(next ? {} : { ongoing: true }) });
      return;
    }
    const hefsek = position(sunset(c.hefsekDay, c.sighting.location));
    const cleanEnd = position(sunset(c.hefsekDay + 7, c.sighting.location));
    const nextStart = next ? dayFromIso(next.sighting.date) + minutesFromTime(next.sighting.time) / 1440 : Infinity;
    out.push({ kind: 'niddah', start: started, end: hefsek });
    out.push({ kind: 'clean', start: hefsek, end: Math.min(cleanEnd, nextStart) });
  });
  for (const s of separations(result.expected)) out.push({ kind: 'separation', start: position(s.from), end: position(s.to), separation: s });
  for (const custom of data.customOnot) {
    try {
      const t = customOnahTimes(custom, place);
      out.push({ kind: 'custom', start: position(t.from), end: position(t.to), custom });
    } catch (e) {
      if (!(e instanceof NoSunTimesError)) throw e;
    }
  }
  return out;
}

export interface PlacedBand extends Band {
  /** Position inside the week, 0 to 7. */
  from: number;
  to: number;
  lane: number;
  /** The band goes on before or after this week. */
  continuesBefore: boolean;
  continuesAfter: boolean;
}

/** Bands of one week. Times that overlap get a lane each, so that none hides another; niddah and clean days are a background. */
export function weekBands(bands: readonly Band[], firstDay: number): { background: PlacedBand[]; lanes: PlacedBand[]; laneCount: number } {
  const place = (b: Band, lane: number): PlacedBand => ({
    ...b,
    lane,
    from: Math.max(0, b.start - firstDay),
    to: Math.min(7, b.end - firstDay),
    continuesBefore: b.start < firstDay,
    continuesAfter: b.end > firstDay + 7,
  });
  const here = bands.filter((b) => b.end > firstDay && b.start < firstDay + 7);
  const ends: number[] = [];
  const lanes = here
    .filter((b) => b.kind !== 'niddah' && b.kind !== 'clean')
    .sort((a, b) => a.start - b.start || b.end - a.end)
    .map((b) => {
      let lane = ends.findIndex((end) => end <= b.start + 1e-6);
      if (lane < 0) lane = ends.length;
      ends[lane] = b.end;
      return place(b, lane);
    });
  return { background: here.filter((b) => b.kind === 'niddah' || b.kind === 'clean').map((b) => place(b, 0)), lanes, laneCount: ends.length };
}

export type DayWord =
  | 'sighting' | 'hefsek' | 'hefsekPossible' | 'immersion' | 'immersionPostponed' | 'mikvehClosed' | 'ovulation'
  | 'summerTime' | 'winterTime' | 'ongoing';

export interface DayInfo {
  day: number;
  words: DayWord[];
  holidays: Holiday[];
  hasNote: boolean;
  hasObservation: boolean;
  /** Fractions of the civil day, or null where the sun does not rise or set. */
  sun: { rise: number; set: number } | null;
}

export function dayInfo(day: number, data: AppData, result: EngineResult, earlierImmersions: ReadonlyMap<string, number> = new Map(), today?: number): DayInfo {
  const words: DayWord[] = [];
  const latest = result.cycles[result.cycles.length - 1];
  if (day === today && latest && latest.hefsekDay === undefined && dayFromIso(latest.sighting.date) < day) words.push('ongoing');
  for (const c of result.cycles) {
    if (dayFromIso(c.sighting.date) === day) words.push('sighting');
    if (c.hefsekDay === day) words.push('hefsek');
  }
  if (!data.settings.minhagPending && result.next.action === 'hefsek' && result.next.earliestDay === day) words.push('hefsekPossible');
  if ([...earlierImmersions.values()].includes(day)) words.push('immersion');
  if (result.immersion) {
    if (result.immersion.eveningDay === day) words.push('immersion');
    for (const p of result.immersion.postponed) {
      if (p.eveningDay === day) words.push(p.reason === 'expectedOnah' ? 'immersionPostponed' : 'mikvehClosed');
    }
  }
  if (result.ovulationDay === day) words.push('ovulation');
  const place = activeLocation(data);
  const change = clockChangeOn(day, place.tz);
  if (change !== 0) words.push(change > 0 ? 'summerTime' : 'winterTime');
  let sun: DayInfo['sun'] = null;
  try {
    sun = { rise: sunrise(day, place).minutes / 1440, set: sunset(day, place).minutes / 1440 };
  } catch (e) {
    if (!(e instanceof NoSunTimesError)) throw e;
  }
  return {
    day,
    words,
    holidays: holidaysOn(day, holidayPlace(data.settings)),
    hasNote: data.notes.some((n) => dayFromIso(n.date) === day),
    hasObservation: data.observations.some((o) => dayFromIso(o.date) === day),
    sun,
  };
}

/** Most telling first: a day in the grid has room for one word, and the day itself says everything. */
const GRID_WORDS: readonly DayWord[] = ['sighting', 'hefsek', 'immersion', 'immersionPostponed', 'mikvehClosed', 'hefsekPossible', 'ongoing'];

/** The one thing written on a day in the grid. A holiday of several days is written on its first. */
export function gridNote(d: DayInfo, before: DayInfo | undefined): { word: DayWord } | { holiday: Holiday } | null {
  const word = GRID_WORDS.find((w) => d.words.includes(w));
  if (word) return { word };
  const holiday = d.holidays.find((h) => !before?.holidays.some((x) => x.key === h.key));
  return holiday ? { holiday } : null;
}

/** What the top of the calendar says. */
export type Headline =
  | { type: 'welcome' }
  /** Nothing to say but the date: what comes next depends on a custom that was not chosen yet. */
  | { type: 'today'; day: number }
  | { type: 'hefsek'; from: number; day: number }
  /** One of the seven clean days, and the immersion night after them; null when a rabbi has to be asked for it. */
  | { type: 'clean'; day: number; n: number; evening: number | null }
  /** There is no date of immersion to give: a rabbi has to be asked. */
  | { type: 'immersionAsk'; day: number }
  | { type: 'immersionTonight'; day: number; n: number | null }
  | { type: 'immersion' | 'immersionPassed' | 'nextSighting'; day: number }
  | { type: 'onahToday' | 'nextOnah'; day: number; onot: ExpectedOnah[] };

type Minute = Pick<LocalMoment, 'day' | 'minutes'>;
const minuteOf = (m: Minute): number => m.day * 1440 + m.minutes;

/** One message only: what can be recorded, then the immersion, and after it the onah that is now or comes next. */
export function headline(result: EngineResult, now: Minute, early = false, minhagPending = false): Headline {
  const { next, immersion } = result;
  if (minhagPending && next.action === 'hefsek') return { type: 'today', day: now.day };
  if (next.action === 'hefsek') {
    const from = early ? next.earliestWithOverride : next.earliestDay;
    return { type: 'hefsek', from, day: Math.max(from, now.day) };
  }
  if (next.afterSunsetOf === null) return { type: 'welcome' };
  const n = cleanDayNumber(now.day, result);
  if (result.immersionNeedsRabbi) {
    const ask = { type: 'immersionAsk', day: now.day } as const;
    if (n !== null) return { type: 'clean', day: now.day, n, evening: null };
    // After the clean days the onot come back to the top, and a notice under it goes on saying to ask.
    return now.day > result.cycles[result.cycles.length - 1]!.hefsekDay! ? nextOnot(result, now) ?? ask : ask;
  }
  if (!immersion) return { type: 'nextSighting', day: next.afterSunsetOf };
  if (immersion.eveningDay === now.day) return { type: 'immersionTonight', day: now.day, n };
  if (immersion.eveningDay > now.day && n !== null) return { type: 'clean', day: now.day, n, evening: immersion.eveningDay };
  if (immersion.eveningDay > now.day) return { type: 'immersion', day: immersion.eveningDay };
  return nextOnot(result, now) ?? { type: 'immersionPassed', day: immersion.eveningDay };
}

/** The onah that is now, or the one that comes next. */
function nextOnot(result: EngineResult, now: Minute): Headline | null {
  const ahead = result.expected.filter((o) => minuteOf(o.to) > minuteOf(now)).sort((a, b) => minuteOf(a.from) - minuteOf(b.from));
  const today = ahead.filter((o) => o.from.day <= now.day);
  if (today.length > 0) return { type: 'onahToday', day: now.day, onot: today };
  const first = ahead[0];
  if (!first) return null;
  return { type: 'nextOnah', day: first.from.day, onot: ahead.filter((o) => o.first === first.first && o.last === first.last) };
}

/** Whether something that ends then is already over. */
export const isOver = (end: Minute, now: Minute): boolean => minuteOf(end) <= minuteOf(now);

/** Nothing is left ahead: the engine calculates only from the latest sighting, and the last of its onot is over. */
export const allPassed = (result: EngineResult, now: Minute): boolean =>
  result.expected.length > 0 && result.expected.every((o) => isOver(o.to, now));

/** Onot that touch a civil day, earliest first. */
export const bandsOnDay = (bands: readonly Band[], day: number): Band[] =>
  bands.filter((b) => b.kind !== 'niddah' && b.kind !== 'clean' && b.end > day && b.start < day + 1).sort((a, b) => a.start - b.start);

/** Which of the seven clean days a civil date is (1 to 7), or null. */
export function cleanDayNumber(day: number, result: EngineResult): number | null {
  for (const c of result.cycles) {
    if (c.hefsekDay === undefined) continue;
    const n = day - c.hefsekDay;
    if (n >= 1 && n <= 7) return n;
  }
  return null;
}

export const isFuture = (date: string, time: string, tz: string, now: number = Date.now()): boolean =>
  instantFromLocal(dayFromIso(date), minutesFromTime(time), tz) > now;
