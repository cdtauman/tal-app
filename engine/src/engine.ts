/** The calculation: a list of events and a custom in, everything the interface shows out. */
import { dayFromIso } from './civil.ts';
import {
  addMonths, dayFromHebrew, daysInMonth, hebrewFromDay, tishaBeavObserved, AV, TISHREI,
} from './hebrew.ts';
import {
  onahDay, onahEnd, onahIndex, onahOfTime, onahPart, onahStart, type OnahIndex, type OnahPart,
} from './onah.ts';
import { compareToFixed, detectPatterns, detectSkipping, fixedOnot, lastNiddahDay, patternKey } from './patterns.ts';
import { POLICY, type PolicyKey } from './policy.ts';
import type { MinhagSettings } from './settings.ts';
import type { GeoLocation } from './sun.ts';
import type {
  Cycle, EngineEvent, EngineResult, ExpectedOnah, FixedVeset, Immersion, NextStep, OnahKind, PostponeReason,
  PatternAnswer, Question, QuestionKind, Reason, SightingEvent,
} from './types.ts';

export class EventOrderError extends Error {
  readonly eventId: string;
  constructor(message: string, eventId: string) {
    super(message);
    this.name = 'EventOrderError';
    this.eventId = eventId;
  }
}

export interface ComputeOptions {
  /** Manual mode: no onot are calculated and no questions are asked. */
  manualMode?: boolean;
}

interface Rejection {
  key: string;
  /** Cycle that was the latest when the pattern was rejected. */
  cycle: number;
}

const ANSWERS: Record<QuestionKind, readonly PatternAnswer[]> = {
  establish: ['accept', 'reject'],
  matchesDormant: ['accept', 'reject'],
  suggestDormant: ['makeDormant', 'keepActive', 'remove'],
  suggestUproot: ['makeDormant', 'keepActive', 'remove'],
};

/** A new sighting is possible only after sunset of the sighting day plus this many days. */
const EARLIEST_NEXT_SIGHTING = 6;
const DAYS_FROM_HEFSEK_TO_IMMERSION = 7;
const OVULATION_BEFORE_INTERVAL = 14;

/** The first onah counted after a hefsek: the night that follows the hefsek day. */
const firstCleanOnah = (hefsekDay: number): OnahIndex => onahIndex(hefsekDay + 1, 'night');

function addSighting(cycles: Cycle[], event: SightingEvent): void {
  const previous = cycles[cycles.length - 1];
  const civilDay = dayFromIso(event.date);
  const onah = onahOfTime(civilDay, event.time, event.location);
  if (previous && onah <= previous.onah) {
    throw new EventOrderError('A sighting must come after the previous sighting', event.id);
  }
  const cycle: Cycle = { sighting: event, onah, day: onahDay(onah), part: onahPart(onah) };
  if (previous?.hefsekDay !== undefined && cycle.day <= previous.hefsekDay) {
    throw new EventOrderError('A sighting must come after the hefsek before it', event.id);
  }
  const cancelled = event.birthOrMiscarriageSincePrevious === true && POLICY.birthCancelsInterval.value;
  if (previous && !cancelled) {
    cycle.intervalDays = cycle.day - previous.day + 1;
    if (previous.hefsekDay !== undefined) {
      cycle.intervalOnot = onah - firstCleanOnah(previous.hefsekDay) + 1;
    }
  }
  cycles.push(cycle);
}

// --- Replay: cycles, fixed veset and open questions ---------------------------------------------------

interface Replay {
  cycles: Cycle[];
  fixed: FixedVeset | null;
  /** Cycles outside the fixed veset since it was accepted. */
  deviated: Set<number>;
  /** The anchor of a fixed veset that became dormant or was removed. */
  endedAnchor: number | null;
  questions: Question[];
}

function replay(events: readonly EngineEvent[]): Replay {
  const cycles: Cycle[] = [];
  const rejections: Rejection[] = [];
  let fixed: FixedVeset | null = null;
  /** True once the user answered the lapse question about the present count. */
  let lapseAnswered = false;
  let revivalRejectedAt = -1;
  let dormantMatches = 0;
  let endedAnchor: number | null = null;
  const deviated = new Set<number>();

  const questions = (): Question[] => {
    const out: Question[] = [];
    const latest = cycles.length - 1;
    if (latest < 0) return out;
    const matchesActive = fixed?.state === 'active' && fixed.lastMatch === latest;

    if (fixed?.state === 'active' && !lapseAnswered) {
      if (fixed.emptyPasses >= POLICY.dormantAfterEmptyPasses.value) {
        out.push({ kind: 'suggestDormant', pattern: fixed.pattern, key: fixed.key, emptyPasses: fixed.emptyPasses });
      } else if (
        fixed.pattern.kind === 'everyFewMonths' &&
        fixed.deviations >= POLICY.alternatingUprootAfterDeviations.value
      ) {
        out.push({ kind: 'suggestUproot', pattern: fixed.pattern, key: fixed.key, deviations: fixed.deviations });
      }
    }
    const revives =
      fixed?.state === 'dormant' && fixed.lastMatch === latest && dormantMatches >= POLICY.matchesToOfferRevival.value;
    if (fixed && revives && revivalRejectedAt !== latest) {
      out.push({ kind: 'matchesDormant', pattern: fixed.pattern, key: fixed.key });
    }
    if (matchesActive || (fixed?.state === 'active' && !POLICY.newPatternOfferedWhileActive.value)) return out;
    for (const d of detectPatterns(cycles)) {
      if (fixed && d.key === fixed.key) continue;
      const rejected = rejections.some(
        (r) => r.key === d.key && (POLICY.rejectionScope.value === 'forever' || d.runStart <= r.cycle),
      );
      if (rejected) continue;
      out.push({ kind: 'establish', pattern: d.pattern, key: d.key, sightings: d.sightings, completedAt: d.completedAt });
    }
    return out;
  };

  for (const event of events) {
    if (event.type === 'sighting') {
      addSighting(cycles, event);
      const current = fixed as FixedVeset | null;
      if (!current) continue;
      const relation = compareToFixed(current.pattern, cycles, current.anchor);
      if (event.birthOrMiscarriageSincePrevious === true && !POLICY.birthKeepsActiveFixed.value) {
        fixed = null;
        endedAnchor = current.anchor;
      } else if (relation.matches) {
        fixed = { ...current, lastMatch: cycles.length - 1, emptyPasses: 0, deviations: 0 };
        lapseAnswered = false;
        if (current.state === 'dormant') dormantMatches++;
      } else {
        deviated.add(cycles.length - 1);
        dormantMatches = 0;
        const passes = POLICY.earlySightingIsNotAPass.value ? relation.emptyPasses : Math.max(1, relation.emptyPasses);
        if (passes > 0 || current.pattern.kind === 'everyFewMonths') lapseAnswered = false;
        fixed = { ...current, emptyPasses: current.emptyPasses + passes, deviations: current.deviations + 1 };
      }
      continue;
    }

    const latest = cycles[cycles.length - 1];
    if (event.type === 'hefsek') {
      if (!latest) throw new EventOrderError('A hefsek needs a sighting before it', event.id);
      if (latest.hefsek) throw new EventOrderError('This sighting already has a hefsek', event.id);
      const day = dayFromIso(event.date);
      if (day < latest.day) throw new EventOrderError('A hefsek cannot precede its sighting', event.id);
      latest.hefsek = event;
      latest.hefsekDay = day;
      continue;
    }

    if (event.answer === 'unanswered') continue;
    const question = questions().find((q) => q.kind === event.question && q.key === event.pattern);
    // Editing earlier records can make an old answer meaningless; it is then ignored, not an error.
    if (!question || !ANSWERS[question.kind].includes(event.answer)) continue;
    const at = cycles.length - 1;
    switch (event.answer) {
      case 'accept':
        fixed = {
          pattern: question.pattern,
          key: question.key,
          state: 'active',
          anchor: question.kind === 'establish' ? question.completedAt : at,
          lastMatch: at,
          emptyPasses: 0,
          deviations: 0,
        };
        lapseAnswered = false;
        deviated.clear();
        endedAnchor = null;
        break;
      case 'reject':
        if (question.kind === 'matchesDormant') revivalRejectedAt = at;
        else rejections.push({ key: question.key, cycle: at });
        break;
      case 'makeDormant':
        endedAnchor = fixed!.anchor;
        fixed = { ...fixed!, state: 'dormant' };
        dormantMatches = 0;
        break;
      case 'remove':
        endedAnchor = fixed!.anchor;
        fixed = null;
        break;
      case 'keepActive':
        lapseAnswered = true;
        if (fixed && POLICY.keepActiveAsksAgain.value === 'afterFullCount') {
          fixed = { ...fixed, emptyPasses: 0, deviations: 0 };
        }
        break;
    }
  }
  return { cycles, fixed, deviated, endedAnchor, questions: questions() };
}

// --- Expected onot --------------------------------------------------------------------------------------

class Collector {
  private readonly found = new Map<string, Omit<ExpectedOnah, 'from' | 'to'>>();

  /** The same onah for the same cause is one row, with all its reasons. */
  add(kind: OnahKind, orZarua: boolean, first: OnahIndex, last: OnahIndex, reason: Reason, policies: PolicyKey[]): void {
    const key = `${kind}|${orZarua}|${first}|${last}`;
    const present = this.found.get(key);
    if (present) {
      present.reasons.push(reason);
      present.policies = [...new Set([...present.policies, ...policies])];
    } else {
      this.found.set(key, { kind, orZarua, first, last, reasons: [reason], policies: [...policies] });
    }
  }

  finish(location: GeoLocation, sourceOf: (r: Reason) => GeoLocation): ExpectedOnah[] {
    return [...this.found.values()]
      .map((o) => {
        const place = POLICY.onotLocation.value === 'lastSighting' ? location : sourceOf(o.reasons[0]!);
        return { ...o, from: onahStart(o.first, place), to: onahEnd(o.last, place) };
      })
      .sort((a, b) => a.first - b.first || a.last - b.last || Number(b.orZarua) - Number(a.orZarua));
  }
}

function addOnahBeinonit(out: Collector, last: Cycle, s: MinhagSettings): void {
  const ordinaryOrZarua = s.orZarua === 'lastCycleOnly' || s.orZarua === 'includingCarriedIntervals';
  const fullDay = s.onahBeinonitLength === 'fullDay';
  for (const dayNumber of s.onahBeinonitDays) {
    const day = last.day + dayNumber - 1;
    const first = onahIndex(day, fullDay ? 'night' : last.part);
    const end = fullDay ? onahIndex(day, 'day') : first;
    const reason: Reason = { rule: 'onahBeinonit', dayNumber, fullDay, sightingId: last.sighting.id };
    out.add('onahBeinonit', false, first, end, reason, []);
    // Only before day 30. For a whole day after a daytime sighting it is already inside the day itself.
    if (ordinaryOrZarua && dayNumber === 30 && (!fullDay || last.part === 'night')) {
      out.add('onahBeinonit', true, first - 1, first - 1, reason, []);
    }
  }
}

interface MonthTarget {
  day: number;
  movedFrom30: boolean;
}

/** The date `offset` months after the sighting, or null when that month has no such date and it is not observed. */
function monthTarget(day: number, offset: number, s: MinhagSettings): MonthTarget | null {
  const h = hebrewFromDay(day);
  const m = addMonths(h.year, h.month, offset);
  const length = daysInMonth(m.year, m.month);
  if (h.day <= length) return { day: dayFromHebrew(m.year, m.month, h.day), movedFrom30: false };
  if (s.day30InShortMonth === 'notObserved') return null;
  return { day: dayFromHebrew(m.year, m.month, length) + 1, movedFrom30: true };
}

/** Which sightings the ordinary vesatot are taken from. */
interface Sources {
  from: number;
  includes: (cycle: number) => boolean;
  policies: (cycle: number) => PolicyKey[];
}

function addDaysOfMonth(out: Collector, cycles: readonly Cycle[], sources: Sources, s: MinhagSettings): void {
  const ordinaryOrZarua = s.orZarua === 'lastCycleOnly' || s.orZarua === 'includingCarriedIntervals';
  const last = cycles.length - 1;
  for (let i = sources.from; i <= last; i++) {
    if (!sources.includes(i)) continue;
    const source = cycles[i]!;
    if (!s.carryDayOfMonth && i < last && !POLICY.pendingEarlierDateShownWithoutCarry.value) continue;
    const policies = sources.policies(i);
    if (!s.carryDayOfMonth && i < last) policies.push('pendingEarlierDateShownWithoutCarry');
    let base = source.day;
    let carried = 0;
    let movedBefore = false;
    for (let offset = 1; offset < 1300; offset++) {
      const target = monthTarget(base, offset, s);
      if (!target) {
        if (POLICY.skippedDay30EndsCarry.value || !s.carryDayOfMonth) break;
        continue;
      }
      const at = onahIndex(target.day, source.part);
      // The cycle in which the date falls: the latest sighting that is not after it.
      let j = i;
      while (j < last && cycles[j + 1]!.onah <= at) j++;
      if (j > i && cycles[j]!.onah === at) break; // It is now the date of that sighting.
      if (target.day <= lastNiddahDay(cycles[j]!)) {
        if (!s.carryDayOfMonth) break;
        if (target.movedFrom30) {
          movedBefore = true;
          if (POLICY.movedDay30ContinuesFrom.value === 'firstOfMonth') {
            base = target.day;
            offset = 0;
          }
        }
        carried++;
        continue;
      }
      if (j < last) break; // Passed in cleanliness without a sighting: uprooted.
      const reason: Reason = {
        rule: 'dayOfMonth',
        sightingId: source.sighting.id,
        hebrewDay: hebrewFromDay(source.day).day,
        monthsCarried: carried,
        movedFrom30: target.movedFrom30,
      };
      if (movedBefore) policies.push('movedDay30ContinuesFrom');
      out.add('dayOfMonth', false, at, at, reason, policies);
      // "The last cycle only" does not say what becomes of an earlier date that is still to come.
      const unclear = s.orZarua === 'lastCycleOnly' && i < last;
      if (ordinaryOrZarua && carried === 0 && (!unclear || POLICY.orZaruaOnPendingEarlierDate.value)) {
        out.add('dayOfMonth', true, at - 1, at - 1, reason, unclear ? [...policies, 'orZaruaOnPendingEarlierDate'] : policies);
      }
      break;
    }
  }
}

interface LiveInterval {
  /** Cycle whose sighting ended the interval. */
  cycle: number;
  at: OnahIndex;
  reason: Reason;
}

/** Intervals that are still observed after the latest sighting, oldest first. */
function liveIntervals(cycles: readonly Cycle[], from: number, s: MinhagSettings): LiveInterval[] {
  const last = cycles.length - 1;
  const byOnot = s.intervalCount === 'onotFromHefsek';
  const lengthOf = (c: Cycle): number | undefined => (byOnot ? c.intervalOnot : c.intervalDays);

  /** Where an interval lands when counted from cycle j, or null when that count has not started yet. */
  const landing = (k: number, j: number): OnahIndex | null => {
    const source = cycles[k]!;
    const start = cycles[j]!;
    if (!byOnot) return onahIndex(start.day + source.intervalDays! - 1, source.part);
    return start.hefsekDay === undefined ? null : firstCleanOnah(start.hefsekDay) + source.intervalOnot! - 1;
  };

  let candidates: number[] = [];
  for (let k = Math.max(1, from); k <= last; k++) {
    if (lengthOf(cycles[k]!) !== undefined) candidates.push(k);
  }
  if (s.shortUprootsLong === 'lastThreeIntervalsOnly') {
    candidates = candidates.slice(-POLICY.recentIntervalsConsidered.value);
  } else if (s.shortUprootsLong === 'yes') {
    candidates = candidates.slice(-1);
  }

  const live: LiveInterval[] = [];
  for (const k of candidates) {
    const max = POLICY.maxIntervalDays.value;
    if (max !== null && cycles[k]!.intervalDays! > max) continue;
    let uprooted = false;
    for (let j = k; j < last && !uprooted; j++) {
      const at = landing(k, j);
      const next = cycles[j + 1]!;
      uprooted =
        at !== null && onahDay(at) > lastNiddahDay(cycles[j]!) &&
        (POLICY.intervalUprootedAfter.value === 'itsOnah' ? at < next.onah : onahDay(at) < next.day);
    }
    const at = landing(k, last);
    if (uprooted || at === null) continue;
    const fromId = cycles[k - 1]!.sighting.id;
    const toId = cycles[k]!.sighting.id;
    const previous = k < last;
    const reason: Reason = byOnot
      ? {
          rule: 'intervalOnot', fromId, toId, previous,
          onot: cycles[k]!.intervalOnot!,
          countedFromHefsekId: cycles[last]!.hefsek!.id,
        }
      : {
          rule: 'intervalDays', fromId, toId, previous,
          days: cycles[k]!.intervalDays!,
          countedFromId: cycles[last]!.sighting.id,
        };
    live.push({ cycle: k, at, reason });
  }
  return live;
}

function addIntervals(out: Collector, cycles: readonly Cycle[], sources: Sources, s: MinhagSettings): void {
  const last = cycles.length - 1;
  for (const { cycle, at, reason } of liveIntervals(cycles, sources.from, s)) {
    if (!sources.includes(cycle)) continue;
    const policies = sources.policies(cycle);
    if (s.shortUprootsLong === 'lastThreeIntervalsOnly') policies.push('recentIntervalsConsidered');
    out.add('interval', false, at, at, reason, policies);
    if (s.orZarua === 'includingCarriedIntervals' || (s.orZarua === 'lastCycleOnly' && cycle === last)) {
      out.add('interval', true, at - 1, at - 1, reason, policies);
    }
  }
}

const PATTERN_POLICY: Record<FixedVeset['pattern']['kind'], PolicyKey[]> = {
  fixedInterval: [],
  fixedHebrewDate: ['fixedDateSightings', 'fixedDateOccurrencesShown'],
  fixedWeekday: ['fixedWeekdaySightings', 'scheduledOccurrencesShown'],
  everyFewMonths: ['alternatingSightings', 'scheduledOccurrencesShown'],
};

function expectedOnot({ cycles, fixed, deviated, endedAnchor }: Replay, s: MinhagSettings): ExpectedOnah[] {
  const last = cycles.length - 1;
  if (last < 0) return [];
  const out = new Collector();
  const birth = lastBirth(cycles);
  const sources: Sources = { from: birth, includes: () => true, policies: () => [] };
  if (fixed?.state === 'active') {
    const { onot, continued } = fixedOnot(fixed, cycles);
    const policies = [...PATTERN_POLICY[fixed.pattern.kind], ...(continued ? ['scheduleContinuesAfterShown' as const] : [])];
    for (const at of onot) {
      const reason: Reason = {
        rule: 'fixed',
        pattern: fixed.pattern,
        anchorId: cycles[fixed.anchor]!.sighting.id,
        countedFromId: cycles[fixed.pattern.kind === 'fixedInterval' ? last : fixed.anchor]!.sighting.id,
      };
      out.add('fixed', false, at, at, reason, policies);
      if (s.orZarua !== 'none') out.add('fixed', true, at - 1, at - 1, reason, policies);
    }
    sources.from = Math.max(birth, fixed.anchor);
    if (fixed.lastMatch === last) {
      // The latest sighting fits, so it adds nothing. What earlier sightings outside the veset left may remain.
      sources.includes = (i) => POLICY.ordinaryVesatotStayAfterReturnToFixed.value && deviated.has(i);
      sources.policies = () => ['ordinaryVesatotStayAfterReturnToFixed'];
    }
  } else if (endedAnchor !== null) {
    if (!POLICY.allSightingsReturnAfterFixedEnds.value) sources.from = Math.max(birth, endedAnchor);
    sources.policies = (i) => (i < endedAnchor ? ['allSightingsReturnAfterFixedEnds'] : []);
  }
  if (sources.includes(last) && (fixed?.state !== 'active' || POLICY.onahBeinonitWithActiveFixed.value)) {
    addOnahBeinonit(out, cycles[last]!, s);
  }
  addDaysOfMonth(out, cycles, sources, s);
  addIntervals(out, cycles, sources, s);
  const place = new Map(cycles.map((c) => [c.sighting.id, c.sighting.location]));
  const lastPlace = cycles[last]!.sighting.location;
  return out.finish(lastPlace, (r) => {
    const id = r.rule === 'dayOfMonth' || r.rule === 'onahBeinonit' ? r.sightingId : r.rule === 'fixed' ? r.anchorId : r.toId;
    return place.get(id) ?? lastPlace;
  });
}

/** The latest sighting after a birth or miscarriage; ordinary vesatot are not taken from before it. */
function lastBirth(cycles: readonly Cycle[]): number {
  if (!POLICY.birthClearsEarlierVesatot.value) return 0;
  for (let i = cycles.length - 1; i > 0; i--) {
    if (cycles[i]!.sighting.birthOrMiscarriageSincePrevious) return i;
  }
  return 0;
}

// --- Immersion, ovulation, next step -----------------------------------------------------------------------

function fastOnNight(halachicDay: number): PostponeReason | null {
  const blocked = POLICY.immersionBlockedOnFastNights.value;
  const h = hebrewFromDay(halachicDay);
  if (blocked.includes('yomKippur') && h.month === TISHREI && h.day === 10) return 'yomKippur';
  if (blocked.includes('tishaBeav') && h.month === AV) {
    const observed = tishaBeavObserved(h.year);
    const ninth = dayFromHebrew(h.year, AV, 9);
    const rule = POLICY.tishaBeavOnShabbat.value;
    if (rule !== 'ninthOfAv' && halachicDay === observed) return 'tishaBeav';
    if (rule !== 'observedFast' && halachicDay === ninth) return 'tishaBeav';
  }
  return null;
}

function immersionAfter(hefsekDay: number, expected: readonly ExpectedOnah[]): Immersion {
  const postponed: Immersion['postponed'] = [];
  let eveningDay = hefsekDay + DAYS_FROM_HEFSEK_TO_IMMERSION;
  for (let tries = 0; tries < 60; tries++) {
    const night = onahIndex(eveningDay + 1, 'night');
    const blocking = expected.filter(
      (o) =>
        o.first <= night &&
        night <= o.last &&
        (o.orZarua ? POLICY.immersionBlockedByOrZarua.value : POLICY.immersionBlockedByKinds.value.includes(o.kind)),
    );
    const reason: PostponeReason | null = fastOnNight(eveningDay + 1) ?? (blocking.length > 0 ? 'expectedOnah' : null);
    if (!reason || (postponed.length > 0 && !POLICY.immersionRepeatsUntilPermitted.value)) break;
    postponed.push({ eveningDay, reason, kinds: [...new Set(blocking.map((o) => o.kind))] });
    eveningDay++;
  }
  return { eveningDay, postponed };
}

function ovulationEstimate(cycles: readonly Cycle[], s: MinhagSettings): number | null {
  const last = cycles.length - 1;
  const newest = cycles[last];
  if (!newest || newest.intervalDays === undefined) return null;
  if (newest.intervalDays < POLICY.ovulationMinIntervalDays.value) return null;
  const live = liveIntervals(cycles, last, s).find((i) => i.cycle === last);
  if (!live) return null;
  const civilStart = onahPart(live.at) === 'night' ? onahDay(live.at) - 1 : onahDay(live.at);
  return civilStart - OVULATION_BEFORE_INTERVAL;
}

function nextStep(cycles: readonly Cycle[], s: MinhagSettings): NextStep {
  const last = cycles[cycles.length - 1];
  if (!last) return { action: 'sighting', afterSunsetOf: null };
  if (last.hefsekDay === undefined) {
    const earliestDay = last.day + s.earliestHefsekDay - 1;
    return { action: 'hefsek', earliestDay, earliestWithOverride: POLICY.earlyHefsekAllowed.value ? last.day : earliestDay };
  }
  return { action: 'sighting', afterSunsetOf: Math.max(last.hefsekDay, last.day + EARLIEST_NEXT_SIGHTING) };
}

export function compute(
  events: readonly EngineEvent[],
  settings: MinhagSettings,
  options: ComputeOptions = {},
): EngineResult {
  const state = replay(events);
  const manual = options.manualMode === true;
  const expected = manual ? [] : expectedOnot(state, settings);
  const last = state.cycles[state.cycles.length - 1];
  const needsRabbi = last?.hefsekDay !== undefined && last.sighting.birthOrMiscarriageSincePrevious === true
    && POLICY.immersionAfterBirth.value === 'askRabbi';
  return {
    cycles: state.cycles,
    expected,
    fixed: state.fixed,
    questions: manual ? [] : state.questions,
    skipping: manual ? null : detectSkipping(state.cycles),
    next: nextStep(state.cycles, settings),
    immersion: last?.hefsekDay === undefined || needsRabbi ? null : immersionAfter(last.hefsekDay, expected),
    immersionNeedsRabbi: needsRabbi,
    ovulationDay: manual ? null : ovulationEstimate(state.cycles, settings),
  };
}

// --- Checks before a record is saved -------------------------------------------------------------------------

export type RecordCheck = 'ok' | 'tooEarly' | 'needsOverride' | 'wrongStep';

export function checkHefsek(result: EngineResult, day: number): RecordCheck {
  if (result.next.action !== 'hefsek') return 'wrongStep';
  if (day >= result.next.earliestDay) return 'ok';
  return day >= result.next.earliestWithOverride ? 'needsOverride' : 'tooEarly';
}

export function checkSighting(result: EngineResult, date: string, time: string, location: GeoLocation): RecordCheck {
  if (result.next.action !== 'sighting') return 'wrongStep';
  if (result.next.afterSunsetOf === null) return 'ok';
  const onah = onahOfTime(dayFromIso(date), time, location);
  return onahDay(onah) > result.next.afterSunsetOf ? 'ok' : 'tooEarly';
}

/** Start and end of one onah, for custom onot that the user adds. */
export function onahTimes(day: number, part: OnahPart, location: GeoLocation): Pick<ExpectedOnah, 'from' | 'to'> {
  const at = onahIndex(day, part);
  return { from: onahStart(at, location), to: onahEnd(at, location) };
}

export { patternKey };
