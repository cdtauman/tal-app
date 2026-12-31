/** What the statistics screen shows. The averages themselves come from the engine. */
import { dayFromIso, type CycleStats, type StatsRange, type Summary } from '../../engine/src/index.ts';

export const SERIES = ['bleeding', 'niddah', 'clean', 'length'] as const;
export type Series = (typeof SERIES)[number];

/** The engine counts a cycle like the interval, with both ends. Doctors, and every other calendar, count one day less. */
const COUNTED_TWICE = 1;

export const medicalLength = (s: Summary | null): Summary | null =>
  s && { ...s, average: s.average - COUNTED_TWICE, min: s.min - COUNTED_TWICE, max: s.max - COUNTED_TWICE };

/**
 * Days of one series in one cycle, or null while unknown. The length is the one doctors count.
 * A sighting before the end of the seven clean days gives a negative count; no clean days were left then.
 */
export function daysOf(cycle: CycleStats, series: Series): number | null {
  const days = cycle[series];
  return days === null ? null : Math.max(0, series === 'length' ? days - COUNTED_TWICE : days);
}

/** The range between two date fields. An empty field leaves that side open; null when the end is before the start. */
export function datesRange(from: string, to: string): StatsRange | null {
  const start = from ? dayFromIso(from) : -Infinity;
  const end = to ? dayFromIso(to) : Infinity;
  return end < start ? null : { type: 'dates', from: start, to: end };
}

/** Marks of the days axis: at most six steps, whole weeks as soon as they fit. */
export function axisTicks(highest: number): number[] {
  let step = 1;
  for (const next of [2, 7]) if (highest / step > 6) step = next;
  while (highest / step > 6) step *= 2;
  const count = Math.max(1, Math.ceil(highest / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/** The largest value among the visible series. */
export const highestOf = (cycles: readonly CycleStats[], visible: readonly Series[]): number =>
  Math.max(0, ...cycles.flatMap((c) => visible.map((s) => daysOf(c, s) ?? 0)));
