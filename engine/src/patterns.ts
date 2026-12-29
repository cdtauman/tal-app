/** Recognition of fixed patterns, and what a fixed veset predicts. */
import { weekdayOfDay } from './civil.ts';
import { addMonths, dayFromHebrew, daysInMonth, hebrewFromDay, monthsBetween, type HebrewDate } from './hebrew.ts';
import { onahDay, onahIndex, type OnahIndex } from './onah.ts';
import { POLICY } from './policy.ts';
import type { Cycle, FixedPattern, FixedVeset, SkippingAlert } from './types.ts';

export function patternKey(p: FixedPattern): string {
  switch (p.kind) {
    case 'fixedInterval':
      return `fixedInterval:${p.intervalDays}:${p.part}`;
    case 'fixedHebrewDate':
      return `fixedHebrewDate:${p.hebrewDay}:${p.part}`;
    case 'fixedWeekday':
      return `fixedWeekday:${p.weeks}:${p.weekday}:${p.part}`;
    case 'everyFewMonths':
      return `everyFewMonths:${p.months}:${p.hebrewDay}:${p.part}`;
  }
}

export interface DetectedPattern {
  pattern: FixedPattern;
  key: string;
  /** First cycle of the run that fits the pattern. */
  runStart: number;
  /** The cycle whose sighting completed the pattern. The run may already be longer. */
  completedAt: number;
  /** How many sightings the run has. */
  sightings: number;
}

/** Days after the sighting day that still count as niddah when no hefsek was recorded (always the 5th day). */
const NIDDAH_DAYS_WITHOUT_HEFSEK = 4;

/** The last day of niddah in a cycle, for deciding whether a date passed in cleanliness. */
export const lastNiddahDay = (c: Cycle): number => c.hefsekDay ?? c.day + NIDDAH_DAYS_WITHOUT_HEFSEK;

const breaksRun = (c: Cycle): boolean =>
  POLICY.birthBreaksPatterns.value && c.sighting.birthOrMiscarriageSincePrevious === true;

/**
 * The longest run ending at the last cycle in which every neighbouring pair satisfies `fits`,
 * returned as the index of its first cycle.
 */
function runStart(cycles: readonly Cycle[], fits: (earlier: Cycle, later: Cycle) => boolean): number {
  let start = cycles.length - 1;
  while (start > 0) {
    const later = cycles[start]!;
    const earlier = cycles[start - 1]!;
    if (breaksRun(later) || !fits(earlier, later)) break;
    start--;
  }
  return start;
}

const hebrewOf = (c: Cycle): HebrewDate => hebrewFromDay(c.day);

/** Every fixed pattern that the latest sightings complete. */
export function detectPatterns(cycles: readonly Cycle[]): DetectedPattern[] {
  const found: DetectedPattern[] = [];
  const last = cycles[cycles.length - 1];
  const previous = cycles[cycles.length - 2];
  if (!last || !previous) return found;
  const part = last.part;
  const lastHebrew = hebrewOf(last);

  const add = (pattern: FixedPattern, start: number, needed: number): void => {
    const sightings = cycles.length - start;
    if (sightings < needed) return;
    found.push({ pattern, key: patternKey(pattern), runStart: start, completedAt: start + needed - 1, sightings });
  };

  // The same date in consecutive Hebrew months.
  const sameDate = (months: number) => (a: Cycle, b: Cycle) => {
    const ha = hebrewOf(a);
    const hb = hebrewOf(b);
    return a.part === b.part && ha.day === hb.day && monthsBetween(ha, hb) === months;
  };
  add(
    { kind: 'fixedHebrewDate', part, hebrewDay: lastHebrew.day },
    runStart(cycles, sameDate(1)),
    POLICY.fixedDateSightings.value,
  );

  // The same weekday, the same number of weeks apart.
  const apart = last.day - previous.day;
  if (apart % 7 === 0) {
    const weeks = apart / 7;
    const allowed = POLICY.fixedWeekdayWeeks.value;
    if (allowed === 'any' || allowed.includes(weeks)) {
      add(
        { kind: 'fixedWeekday', part, weeks, weekday: weekdayOfDay(last.day) },
        runStart(cycles, (a, b) => a.part === b.part && b.day - a.day === apart),
        POLICY.fixedWeekdaySightings.value,
      );
    }
  }

  // The same date every few Hebrew months.
  const monthsApart = monthsBetween(hebrewOf(previous), lastHebrew);
  if (POLICY.alternatingMonths.value.includes(monthsApart)) {
    add(
      { kind: 'everyFewMonths', part, months: monthsApart, hebrewDay: lastHebrew.day },
      runStart(cycles, sameDate(monthsApart)),
      POLICY.alternatingSightings.value,
    );
  }

  // Equal intervals.
  if (last.intervalDays !== undefined) {
    const days = last.intervalDays;
    let start = cycles.length;
    const anyOnah = !POLICY.fixedIntervalNeedsSameOnah.value;
    const fits = (c: Cycle): boolean => c.intervalDays === days && (anyOnah || c.part === part) && !breaksRun(c);
    while (start > 1 && fits(cycles[start - 1]!)) start--;
    // `start` is now the first cycle that ended an equal interval; the run also includes the sighting before it.
    let first = start - 1;
    if (!anyOnah && POLICY.fixedIntervalFirstOnahMustMatch.value && cycles[first]!.part !== part) first++;
    add({ kind: 'fixedInterval', part, intervalDays: days }, first, POLICY.fixedIntervalRepeats.value + 1);
  }
  return found;
}

/** Sightings whose Hebrew date moves by a constant step each month: reported, not calculated. */
export function detectSkipping(cycles: readonly Cycle[]): SkippingAlert | null {
  const needed = POLICY.skippingSightings.value;
  const recent = cycles.slice(-needed);
  if (recent.length < needed) return null;
  const hebrew = recent.map(hebrewOf);
  const step = hebrew[1]!.day - hebrew[0]!.day;
  if (!POLICY.skippingSteps.value.includes(step)) return null;
  for (let i = 1; i < recent.length; i++) {
    if (breaksRun(recent[i]!) || recent[i]!.part !== recent[0]!.part) return null;
    if (monthsBetween(hebrew[i - 1]!, hebrew[i]!) !== 1) return null;
    if (hebrew[i]!.day - hebrew[i - 1]!.day !== step) return null;
  }
  return { part: recent[0]!.part, hebrewDays: hebrew.map((h) => h.day), step };
}

const isScheduled = (p: FixedPattern): boolean => p.kind !== 'fixedInterval';

/** Onot of a calendar-bound pattern that come after `after`, in order, `count` of them. */
function scheduledOnot(pattern: FixedPattern, anchor: Cycle, after: OnahIndex, count: number): OnahIndex[] {
  const out: OnahIndex[] = [];
  if (pattern.kind === 'fixedWeekday') {
    const step = pattern.weeks! * 7;
    const skipped = Math.max(1, Math.floor((onahDay(after) - anchor.day) / step));
    for (let day = anchor.day + skipped * step; out.length < count; day += step) {
      const at = onahIndex(day, pattern.part);
      if (at > after) out.push(at);
    }
    return out;
  }
  const months = pattern.kind === 'everyFewMonths' ? pattern.months! : 1;
  const start = hebrewFromDay(anchor.day);
  const skipped = Math.max(1, Math.floor(monthsBetween(start, hebrewFromDay(onahDay(after))) / months));
  for (let n = skipped; out.length < count && n < skipped + 2000; n++) {
    const m = addMonths(start.year, start.month, n * months);
    if (pattern.hebrewDay! > daysInMonth(m.year, m.month)) continue;
    const at = onahIndex(dayFromHebrew(m.year, m.month, pattern.hebrewDay!), pattern.part);
    if (at > after) out.push(at);
  }
  return out;
}

/** The onot a fixed veset predicts after the latest sighting. Calendar-bound ones are listed from the latest match. */
export function fixedOnot(
  { pattern, anchor, lastMatch }: FixedVeset,
  cycles: readonly Cycle[],
): { onot: OnahIndex[]; continued: boolean } {
  const last = cycles[cycles.length - 1]!;
  if (!isScheduled(pattern)) return { onot: [onahIndex(last.day + pattern.intervalDays! - 1, pattern.part)], continued: false };
  const count =
    pattern.kind === 'fixedHebrewDate'
      ? POLICY.fixedDateOccurrencesShown.value
      : POLICY.scheduledOccurrencesShown.value;
  const start = cycles[anchor]!;
  // A date within the present days of niddah says nothing about the days after them.
  const after = onahIndex(lastNiddahDay(last), 'day');
  if (POLICY.shownOccurrencesRollForward.value) return { onot: scheduledOnot(pattern, start, after, count), continued: false };
  const listedFrom = POLICY.matchRestartsShownOccurrences.value ? cycles[lastMatch]! : start;
  const ahead = scheduledOnot(pattern, start, listedFrom.onah, count).filter((at) => at > after);
  if (ahead.length > 0 || !POLICY.scheduleContinuesAfterShown.value) return { onot: ahead, continued: false };
  return { onot: scheduledOnot(pattern, start, after, count), continued: true };
}

/** How the newest sighting relates to a fixed veset that existed before it. */
export function compareToFixed(
  pattern: FixedPattern,
  cycles: readonly Cycle[],
  anchor: number,
): { matches: boolean; emptyPasses: number } {
  const last = cycles[cycles.length - 1]!;
  const before = cycles[cycles.length - 2]!;
  const cleanFrom = lastNiddahDay(before);
  if (!isScheduled(pattern)) {
    const at = onahIndex(before.day + pattern.intervalDays! - 1, pattern.part);
    const passed = at < last.onah && onahDay(at) > cleanFrom;
    return { matches: at === last.onah, emptyPasses: passed ? 1 : 0 };
  }
  let emptyPasses = 0;
  for (let after = before.onah; ; ) {
    const at = scheduledOnot(pattern, cycles[anchor]!, after, 1)[0];
    if (at === undefined || at > last.onah) return { matches: false, emptyPasses };
    if (at === last.onah) return { matches: true, emptyPasses };
    if (onahDay(at) > cleanFrom) emptyPasses++;
    after = at;
  }
}
