/** Changes to the recorded history, and the checks before a change is kept. */
import {
  compute, dayFromIso, EventOrderError, NoSunTimesError, onahDay, onahOfTime, type EngineResult, type ExpectedOnah,
  type MinhagSettings,
} from '../../engine/src/index.ts';
import { toEvents, type StoredCycle } from './model.ts';

export type HistoryProblem =
  | { type: 'sightingOrder'; cycleId: string }
  | { type: 'sightingBeforeHefsek'; cycleId: string }
  /** Fewer than seven days since the previous sighting. */
  | { type: 'sightingTooEarly'; cycleId: string }
  | { type: 'hefsekBeforeSighting'; cycleId: string }
  | { type: 'hefsekEarly'; cycleId: string }
  | { type: 'missingHefsek'; cycleId: string }
  | { type: 'noSunTimes'; cycleId: string }
  | { type: 'invalidDate'; cycleId: string };

/** Problems that cannot be saved, as opposed to ones that only need a confirmation. */
export const BLOCKING: readonly HistoryProblem['type'][] = [
  'sightingOrder', 'sightingBeforeHefsek', 'hefsekBeforeSighting', 'noSunTimes', 'invalidDate',
];

export const sortCycles = (cycles: readonly StoredCycle[]): StoredCycle[] =>
  [...cycles].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

export function historyProblems(cycles: readonly StoredCycle[], rules: MinhagSettings): HistoryProblem[] {
  const out: HistoryProblem[] = [];
  let previous: { cycle: StoredCycle; onah: number; day: number } | null = null;
  for (const [i, cycle] of cycles.entries()) {
    const cycleId = cycle.id;
    let onah: number;
    let hefsek: number | null;
    try {
      onah = onahOfTime(dayFromIso(cycle.date), cycle.time, cycle.location);
      hefsek = cycle.hefsek ? dayFromIso(cycle.hefsek.date) : null;
    } catch (e) {
      out.push({ type: e instanceof NoSunTimesError ? 'noSunTimes' : 'invalidDate', cycleId });
      continue;
    }
    const day = onahDay(onah);
    if (previous) {
      const before: StoredCycle = previous.cycle;
      if (onah <= previous.onah) out.push({ type: 'sightingOrder', cycleId });
      else if (before.hefsek && day <= dayFromIso(before.hefsek.date)) out.push({ type: 'sightingBeforeHefsek', cycleId });
      else if (day <= previous.day + 6) out.push({ type: 'sightingTooEarly', cycleId });
    }
    if (hefsek !== null) {
      if (hefsek < day) out.push({ type: 'hefsekBeforeSighting', cycleId });
      else if (hefsek < day + rules.earliestHefsekDay - 1 && !cycle.hefsek!.early) out.push({ type: 'hefsekEarly', cycleId });
    } else if (i < cycles.length - 1) {
      out.push({ type: 'missingHefsek', cycleId });
    }
    previous = { cycle, onah, day };
  }
  return out;
}

export interface Computed {
  result: EngineResult;
  /** Set when the saved history cannot be calculated; `result` is then empty. */
  error: { type: 'order' | 'noSunTimes' | 'other'; message: string } | null;
}

export function computeHistory(cycles: readonly StoredCycle[], rules: MinhagSettings, manualMode: boolean): Computed {
  try {
    return { result: compute(toEvents(cycles), rules, { manualMode }), error: null };
  } catch (e) {
    const type = e instanceof EventOrderError ? 'order' : e instanceof NoSunTimesError ? 'noSunTimes' : 'other';
    return { result: compute([], rules), error: { type, message: e instanceof Error ? e.message : String(e) } };
  }
}

const rowKey = (o: ExpectedOnah): string => `${o.kind}|${o.orZarua}|${o.first}|${o.last}`;

/** Which expected onot a change adds and removes. */
export function compareExpected(
  before: readonly ExpectedOnah[],
  after: readonly ExpectedOnah[],
): { added: ExpectedOnah[]; removed: ExpectedOnah[]; same: ExpectedOnah[] } {
  const old = new Set(before.map(rowKey));
  const now = new Set(after.map(rowKey));
  return {
    added: after.filter((o) => !old.has(rowKey(o))),
    removed: before.filter((o) => !now.has(rowKey(o))),
    same: after.filter((o) => old.has(rowKey(o))),
  };
}
