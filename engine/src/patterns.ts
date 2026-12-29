/** Recognition of fixed patterns, and what a fixed veset predicts. */
import { weekdayOfDay } from './civil.ts';
import { addMonths, dayFromHebrew, daysInMonth, hebrewFromDay, monthsBetween, type HebrewDate } from './hebrew.ts';
import { onahDay, onahIndex, type OnahIndex } from './onah.ts';
import { POLICY } from './policy.ts';
import type { Cycle, FixedPattern, SkippingAlert } from './types.ts';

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
    while (start > 1 && cycles[start - 1]!.intervalDays === days && cycles[start - 1]!.part === part) start--;
    // `start` is now the first cycle that ended an equal interval; the run also includes the sighting before it.
    let first = start - 1;
    if (POLICY.fixedIntervalFirstOnahMustMatch.value && cycles[first]!.part !== part) first++;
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
    for (let day = anchor.day + step; out.length < count; day += step) {
      const at = onahIndex(day, pattern.part);
      if (at > after) out.push(at);
    }
    return out;
  }
  const months = pattern.kind === 'everyFewMonths' ? pattern.months! : 1;
  const start = hebrewFromDay(anchor.day);
  for (let n = 1; out.length < count && n < 2000; n++) {
    const m = addMonths(start.year, start.month, n * months);
    if (pattern.hebrewDay! > daysInMonth(m.year, m.month)) continue;
    const at = onahIndex(dayFromHebrew(m.year, m.month, pattern.hebrewDay!), pattern.part);
    if (at > after) out.push(at);
  }
  return out;
}

/**
 * The onot a fixed veset predicts after the latest sighting.
 * `lastMatch` is the latest cycle that fits the pattern; calendar-bound onot are listed from it.
 */
export function fixedOnot(pattern: FixedPattern, cycles: readonly Cycle[], anchor: number, lastMatch: number): OnahIndex[] {
  const last = cycles[cycles.length - 1]!;
  if (!isScheduled(pattern)) return [onahIndex(last.day + pattern.intervalDays! - 1, pattern.part)];
  const count =
    pattern.kind === 'fixedHebrewDate'
      ? POLICY.fixedDateOccurrencesShown.value
      : POLICY.scheduledOccurrencesShown.value;
  const start = cycles[anchor]!;
  if (POLICY.shownOccurrencesRollForward.value) return scheduledOnot(pattern, start, last.onah, count);
  const listedFrom = POLICY.matchRestartsShownOccurrences.value ? cycles[lastMatch]! : start;
  const ahead = scheduledOnot(pattern, start, listedFrom.onah, count).filter((at) => at > last.onah);
  if (ahead.length > 0 || !POLICY.scheduleContinuesAfterShown.value) return ahead;
  return scheduledOnot(pattern, start, last.onah, count);
}

/** How the newest sighting relates to a fixed veset that existed before it. */
export function compareToFixed(
  pattern: FixedPattern,
  cycles: readonly Cycle[],
  anchor: number,
): { matches: boolean; emptyPasses: number } {
  const last = cycles[cycles.length - 1]!;
  const before = cycles[cycles.length - 2]!;
  const cleanFrom = before.hefsekDay ?? before.day;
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
