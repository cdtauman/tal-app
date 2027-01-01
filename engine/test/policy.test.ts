/** Every rule in policy.ts is really obeyed: changing its value changes some result. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compute, dayFromHebrew, dayFromIso, isoFromDay, POLICY, type EngineEvent, type MinhagSettings, type PatternAnswer,
  type PolicyKey, type PolicyRule, type QuestionKind,
} from '../src/index.ts';
import { cases, locations, toEvents } from './cases.ts';

/** Another possible value for each rule. A new rule without one fails the type check. */
const OTHER: { [K in PolicyKey]: unknown } = {
  sunZenithDegrees: 90, boundaryMinuteStartsNextOnah: false, onotLocation: 'sourceSighting',
  immersionBlockedOnFastNights: [], tishaBeavOnShabbat: 'ninthOfAv', immersionBlockedByKinds: [], immersionBlockedByOrZarua: true,
  immersionRepeatsUntilPermitted: false, immersionAfterBirth: 'usual', earlyHefsekAllowed: false,
  maxIntervalDays: 40, recentIntervalsConsidered: 1, intervalUprootedAfter: 'itsDay',
  pendingEarlierDateShownWithoutCarry: false, skippedDay30EndsCarry: false, movedDay30ContinuesFrom: 'firstOfMonth', orZaruaOnPendingEarlierDate: false,
  fixedIntervalRepeats: 2, fixedIntervalNeedsSameOnah: false, fixedIntervalFirstOnahMustMatch: false, fixedDateSightings: 2,
  fixedWeekdaySightings: 4, fixedWeekdayWeeks: [3], alternatingSightings: 4, alternatingMonths: [3], skippingSightings: 4, skippingSteps: [2],
  birthBreaksPatterns: false, rejectionScope: 'forever', newPatternOfferedWhileActive: false,
  scheduledOccurrencesShown: 2, fixedDateOccurrencesShown: 2, shownOccurrencesRollForward: true, matchRestartsShownOccurrences: false,
  scheduleContinuesAfterShown: false, dormantAfterEmptyPasses: 2, earlySightingIsNotAPass: false, keepActiveAsksAgain: 'afterFullCount',
  alternatingUprootAfterDeviations: 1, allSightingsReturnAfterFixedEnds: false, matchesToOfferRevival: 2, onahBeinonitWithActiveFixed: true,
  ordinaryVesatotStayAfterReturnToFixed: false,
  birthCancelsInterval: false, birthClearsEarlierVesatot: false, birthKeepsActiveFixed: false, ovulationMinIntervalDays: 25,
};

interface History {
  events: EngineEvent[];
  settings: MinhagSettings;
}

const BASE = cases[0]!.settings;
const [here, away] = [locations['beitShemesh']!, locations['newYork']!];
const start = dayFromIso('2026-01-05');

/** Sightings on given days with a hefsek five days after each; the reply goes to the first open question of its kind. */
function story(
  days: readonly (number | { day: number; time?: string; birth?: boolean; away?: boolean; reply?: [QuestionKind, PatternAnswer]; hefsek?: number })[],
  settings: Partial<MinhagSettings> = {},
): History {
  const events: EngineEvent[] = [];
  const all = { ...BASE, ...settings };
  days.forEach((d, i) => {
    const s = typeof d === 'number' ? { day: d } : d;
    events.push({
      type: 'sighting', id: `s${i}`, date: isoFromDay(s.day), time: s.time ?? '10:00', location: s.away ? away : here,
      ...(s.birth ? { birthOrMiscarriageSincePrevious: true } : {}),
    });
    if (s.reply) {
      const [question, answer] = s.reply;
      const open = compute(events, all).questions.find((q) => q.kind === question);
      assert.ok(open, `no open question "${question}" after sighting ${i}`);
      events.push({ type: 'patternDecision', id: `d${i}`, question, pattern: open.key, answer });
    }
    if (i < days.length - 1 || s.hefsek !== undefined) events.push({ type: 'hefsek', id: `h${i}`, date: isoFromDay(s.day + (s.hefsek ?? 5)) });
  });
  return { events, settings: all };
}

/** Days from gaps between sightings. */
const spaced = (...gaps: number[]): number[] => gaps.reduce<number[]>((out, g) => [...out, out[out.length - 1]! + g], [start]);
const accept: [QuestionKind, PatternAnswer] = ['establish', 'accept'];
/** Four sightings 27 days apart, accepted as a fixed interval, and then more after the given gaps. */
const fixedThen = (...gaps: number[]) => {
  const days = spaced(27, 27, 27, ...gaps);
  return days.map((day, i) => (i === 3 ? { day, reply: accept } : { day }));
};
const hebrew = (...dates: [year: number, month: number, day: number][]): number[] => dates.map((d) => dayFromHebrew(...d));

const lapsed = fixedThen(32, 32, 32);
const dormant = lapsed.map((d, i) => (i === 6 ? { ...d, reply: ['suggestDormant', 'makeDormant'] as [QuestionKind, PatternAnswer] } : d));
const kept = lapsed.map((d, i) => (i === 6 ? { ...d, reply: ['suggestDormant', 'keepActive'] as [QuestionKind, PatternAnswer] } : d));
const lastDay = (list: readonly { day: number }[]): number => list[list.length - 1]!.day;

const extra: History[] = [
  story([start, { day: start + 27, away: true }]),
  // The minute of sunset itself.
  story([{ day: dayFromIso('2026-09-04'), time: '19:01' }]),
  // 9 Av 5789 falls on Shabbat.
  story([{ day: dayFromHebrew(5789, 5, 9) - 13, hefsek: 5 }], { orZarua: 'none' }),
  story([{ day: dayFromHebrew(5789, 5, 9) - 12, hefsek: 5 }], { orZarua: 'none' }),
  // The night after Yom Kippur is an expected onah.
  story([{ day: dayFromIso('2026-08-24'), time: '02:00', hefsek: 20 }], { orZarua: 'none', onahBeinonitLength: 'sameOnahOnly' }),
  // The interval passed on the night of the same halachic day.
  story([start, { day: start + 27, time: '22:00' }, start + 27 + 28, start + 27 + 28 + 40], { shortUprootsLong: 'no' }),
  // A 30th that moved to the 1st, fell in the days of niddah there, and moves again.
  story(hebrew([5788, 9, 30], [5788, 11, 1]), { day30InShortMonth: 'firstOfFollowingMonth', carryDayOfMonth: true }),
  story(hebrew([5788, 9, 30], [5788, 10, 29]), { day30InShortMonth: 'firstOfFollowingMonth', carryDayOfMonth: true }),
  story(hebrew([5788, 9, 30], [5788, 10, 28]), { day30InShortMonth: 'notObserved', carryDayOfMonth: true }),
  story(spaced(20), { orZarua: 'lastCycleOnly' }),
  // Equal intervals: mixed onot, a different first onah, a birth inside the run.
  story(spaced(27, 27, 27).map((day, i) => ({ day, ...(i === 2 ? { time: '02:00' } : {}) }))),
  story(spaced(27, 27, 27).map((day, i) => ({ day, ...(i === 0 ? { time: '02:00' } : {}) }))),
  story(hebrew([5787, 1, 5], [5787, 2, 5], [5787, 3, 5]).map((day, i) => ({ day, birth: i === 1 }))),
  // Fixed date.
  story(hebrew([5787, 1, 5], [5787, 2, 5], [5787, 3, 5]).map((day, i) => (i === 2 ? { day, reply: accept } : { day }))),
  // Every four weeks: accepted, then a match, then a sighting after all three onot passed.
  story(spaced(28, 28, 28).map((day, i) => (i === 2 ? { day, reply: accept } : { day }))),
  story(spaced(28, 28, 100).map((day, i) => (i === 2 ? { day, reply: accept } : { day }))),
  // The first run is refused, and a new full run follows another gap.
  story(spaced(27, 27, 27, 33, 27, 27, 27).map((day, i) => (i === 3 ? { day, reply: ['establish', 'reject'] } : { day }))),
  // A new run of 32 days while the veset of 27 is active.
  story(lapsed), story(kept), story([...kept, { day: lastDay(kept) + 32 }]), story(fixedThen(20, 20, 20)),
  // An interval of 60 days from before the veset, which became dormant.
  story([{ day: start - 60 }, ...dormant], { shortUprootsLong: 'no' }),
  story(dormant), story([...dormant, { day: lastDay(dormant) + 27 }]),
  story(fixedThen(30)), story(fixedThen(30, 27)),
  story(fixedThen(27).map((d, i) => ({ ...d, birth: i === 4 }))),
  story(spaced(24)),
  // A hefsek after a birth.
  story([start, { day: start + 60, birth: true, hefsek: 5 }]),
];

const corpus: History[] = [
  ...cases.map((c) => ({
    settings: c.settings,
    events: toEvents(c.events, (before, question, kind) =>
      compute(before, c.settings).questions.find((q) => q.kind === question && q.pattern.kind === kind)!.key),
  })),
  ...extra,
];
const results = (): string[] => corpus.map((h) => JSON.stringify(compute(h.events, h.settings)));
const usual = results();

for (const key of Object.keys(POLICY) as PolicyKey[]) {
  test(`the rule "${key}" is obeyed`, () => {
    const entry = POLICY[key] as PolicyRule<unknown>;
    const value = entry.value;
    assert.notDeepEqual(OTHER[key], value);
    entry.value = OTHER[key];
    try {
      assert.ok(results().some((r, i) => r !== usual[i]), 'no result depends on it');
    } finally {
      entry.value = value;
    }
  });
}

test('a long history with a calendar-bound fixed veset is calculated quickly', () => {
  const fixed = hebrew([5760, 1, 5], [5760, 2, 5], [5760, 3, 5]).map((day, i) => (i === 2 ? { day, reply: accept } : { day }));
  const later = Array.from({ length: 400 }, (_, i) => fixed[2]!.day + (i + 1) * 28);
  const long = story([...fixed, ...later]);
  const began = performance.now();
  compute(long.events, long.settings);
  const took = performance.now() - began;
  assert.ok(took < 400, `${Math.round(took)} ms`);
});
