import type { GeoLocation, LocalMoment } from './sun.ts';
import type { OnahIndex, OnahPart } from './onah.ts';
import type { PolicyKey } from './policy.ts';

// --- Input ----------------------------------------------------------------------------------------

export interface SightingEvent {
  type: 'sighting';
  id: string;
  /** Civil date on the wall clock, YYYY-MM-DD. */
  date: string;
  /** Wall-clock time, HH:MM. */
  time: string;
  location: GeoLocation;
  birthOrMiscarriageSincePrevious?: boolean;
}

export interface HefsekEvent {
  type: 'hefsek';
  id: string;
  date: string;
  /** The user confirmed the warning about a hefsek before the customary day. */
  earlyOverrideConfirmed?: boolean;
}

export type QuestionKind = 'establish' | 'suggestDormant' | 'suggestUproot' | 'matchesDormant';
export type PatternKind = 'fixedInterval' | 'fixedHebrewDate' | 'fixedWeekday' | 'everyFewMonths';
export type PatternAnswer = 'accept' | 'reject' | 'makeDormant' | 'keepActive' | 'remove' | 'unanswered';

export interface DecisionEvent {
  type: 'patternDecision';
  id: string;
  question: QuestionKind;
  /** The key of the pattern that was asked about (see patternKey). */
  pattern: string;
  answer: PatternAnswer;
}

export type EngineEvent = SightingEvent | HefsekEvent | DecisionEvent;

// --- Derived records --------------------------------------------------------------------------------

export interface Cycle {
  sighting: SightingEvent;
  /** The onah in which the sighting began. */
  onah: OnahIndex;
  /** Halachic day of the sighting. */
  day: number;
  part: OnahPart;
  hefsek?: HefsekEvent;
  hefsekDay?: number;
  /** Days since the previous sighting, both ends counted. Absent for the first one and after a birth. */
  intervalDays?: number;
  /** Onot from the night after the previous hefsek to this sighting, both ends counted. */
  intervalOnot?: number;
}

export interface FixedPattern {
  kind: PatternKind;
  part: OnahPart;
  /** fixedInterval: length in days, both ends counted. */
  intervalDays?: number;
  /** fixedHebrewDate, everyFewMonths: day of the Hebrew month. */
  hebrewDay?: number;
  /** everyFewMonths: months from one to the next. */
  months?: number;
  /** fixedWeekday: weeks from one to the next. */
  weeks?: number;
  /** fixedWeekday: 0 = Sunday. */
  weekday?: number;
}

export interface FixedVeset {
  pattern: FixedPattern;
  key: string;
  state: 'active' | 'dormant';
  /** Index of the cycle whose sighting completed (or revived) the pattern. */
  anchor: number;
  /** Index of the latest cycle whose sighting fits the pattern. */
  lastMatch: number;
  /** Times its onah passed in cleanliness with no sighting, since it last matched. */
  emptyPasses: number;
  /** Consecutive sightings outside the pattern. */
  deviations: number;
}

export type Question =
  | { kind: 'establish'; pattern: FixedPattern; key: string; sightings: number; completedAt: number }
  | { kind: 'suggestDormant'; pattern: FixedPattern; key: string; emptyPasses: number }
  | { kind: 'suggestUproot'; pattern: FixedPattern; key: string; deviations: number }
  | { kind: 'matchesDormant'; pattern: FixedPattern; key: string };

/** A pattern that is only reported, never calculated. */
export interface SkippingAlert {
  part: OnahPart;
  hebrewDays: number[];
  step: number;
}

// --- Output -------------------------------------------------------------------------------------------

export type OnahKind = 'onahBeinonit' | 'dayOfMonth' | 'interval' | 'fixed';

/** Why an onah is shown. Texts are built from this by the interface. */
export type Reason =
  | { rule: 'onahBeinonit'; dayNumber: 30 | 31; fullDay: boolean; sightingId: string }
  | { rule: 'dayOfMonth'; sightingId: string; hebrewDay: number; monthsCarried: number; movedFrom30: boolean }
  | { rule: 'intervalDays'; fromId: string; toId: string; days: number; countedFromId: string; previous: boolean }
  | { rule: 'intervalOnot'; fromId: string; toId: string; onot: number; countedFromHefsekId: string; previous: boolean }
  | { rule: 'fixed'; pattern: FixedPattern; anchorId: string; countedFromId: string };

export interface ExpectedOnah {
  kind: OnahKind;
  orZarua: boolean;
  first: OnahIndex;
  /** Same as `first`, or the following day part when a whole day is observed. */
  last: OnahIndex;
  from: LocalMoment;
  to: LocalMoment;
  reasons: Reason[];
  /** Uncertain rules this result depends on. */
  policies: PolicyKey[];
}

export type NextStep =
  | { action: 'sighting'; afterSunsetOf: number | null }
  | { action: 'hefsek'; earliestDay: number; earliestWithOverride: number };

export type PostponeReason = 'tishaBeav' | 'yomKippur' | 'expectedOnah';

export interface Immersion {
  /** Civil date of the evening: the immersion is after nightfall. */
  eveningDay: number;
  /** Evenings that were passed over, with the cause. */
  postponed: { eveningDay: number; reason: PostponeReason; kinds: OnahKind[] }[];
}

export interface EngineResult {
  cycles: Cycle[];
  expected: ExpectedOnah[];
  fixed: FixedVeset | null;
  questions: Question[];
  skipping: SkippingAlert | null;
  next: NextStep;
  immersion: Immersion | null;
  /** A hefsek is recorded, and the date of the immersion is withheld until a rabbi is asked: there was a birth or miscarriage. */
  immersionNeedsRabbi: boolean;
  /** Civil date of the estimated ovulation. */
  ovulationDay: number | null;
}
