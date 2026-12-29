/** Averages over completed cycles (2-כללי-חישוב.md, section 9). */
import { dayFromIso } from './civil.ts';
import type { Cycle } from './types.ts';

export interface CycleStats {
  /** 1 for the first recorded cycle. */
  number: number;
  sightingId: string;
  /** Halachic day of the sighting. */
  day: number;
  /** Sighting day to hefsek day, both counted. */
  bleeding: number | null;
  /** Bleeding plus the seven clean days. */
  niddah: number | null;
  /** Interval to the next sighting, both ends counted. None for the last cycle or before a birth. */
  length: number | null;
  /** Length less niddah. */
  clean: number | null;
  /** A birth or miscarriage separates this cycle from the one before it. */
  afterBirth: boolean;
}

export interface Summary {
  count: number;
  average: number;
  min: number;
  max: number;
  /** Population standard deviation. */
  deviation: number;
}

export interface Statistics {
  cycles: CycleStats[];
  bleeding: Summary | null;
  niddah: Summary | null;
  length: Summary | null;
}

export type StatsRange = { type: 'last10' } | { type: 'all' } | { type: 'dates'; from: number; to: number };

const round1 = (n: number): number => Math.round((n + Number.EPSILON) * 10) / 10;

export function summarize(values: readonly number[]): Summary | null {
  if (values.length === 0) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  return {
    count: values.length,
    average: round1(mean),
    min: Math.min(...values),
    max: Math.max(...values),
    deviation: round1(Math.sqrt(variance)),
  };
}

export function cycleStats(cycles: readonly Cycle[]): CycleStats[] {
  return cycles.map((c, i) => {
    const bleeding = c.hefsekDay === undefined ? null : c.hefsekDay - c.day + 1;
    const niddah = bleeding === null ? null : bleeding + 7;
    const length = cycles[i + 1]?.intervalDays ?? null;
    return {
      number: i + 1,
      sightingId: c.sighting.id,
      day: c.day,
      bleeding,
      niddah,
      length,
      clean: length === null || niddah === null ? null : length - niddah,
      afterBirth: c.sighting.birthOrMiscarriageSincePrevious === true,
    };
  });
}

export function statistics(cycles: readonly Cycle[], range: StatsRange): Statistics {
  let chosen = cycleStats(cycles);
  if (range.type === 'last10') chosen = chosen.slice(-10);
  if (range.type === 'dates') {
    // By the date she wrote: an evening sighting belongs to the next halachic day, but is shown under its own date.
    chosen = chosen.filter((c) => {
      const written = dayFromIso(cycles[c.number - 1]!.sighting.date);
      return written >= range.from && written <= range.to;
    });
  }
  const present = (pick: (c: CycleStats) => number | null): number[] =>
    chosen.map(pick).filter((v): v is number => v !== null);
  return {
    cycles: chosen,
    bleeding: summarize(present((c) => c.bleeding)),
    niddah: summarize(present((c) => c.niddah)),
    length: summarize(present((c) => c.length)),
  };
}
