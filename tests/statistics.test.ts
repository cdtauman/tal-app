import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compute, dayFromIso, isoFromDay, minhagById, statistics, type CycleStats, type EngineEvent,
} from '../engine/src/index.ts';
import { axisTicks, datesRange, daysOf, highestOf } from '../src/logic/statistics.ts';

const location = { name: 'ירושלים', lat: 31.778, lon: 35.235, tz: 'Asia/Jerusalem' };
const START = dayFromIso('2026-01-05');

/** Morning sightings after the given gaps in days, each with a hefsek on its fifth day. */
function cyclesAfter(gaps: readonly number[], birthAt = -1) {
  const events: EngineEvent[] = [];
  let day = START;
  [0, ...gaps].forEach((gap, i) => {
    day += gap;
    events.push({
      type: 'sighting', id: `s${i}`, date: isoFromDay(day), time: '10:00', location,
      ...(i === birthAt ? { birthOrMiscarriageSincePrevious: true } : {}),
    });
    events.push({ type: 'hefsek', id: `h${i}`, date: isoFromDay(day + 4) });
  });
  return compute(events, minhagById('willig').settings).cycles;
}

const cycle = (values: Partial<CycleStats>): CycleStats => ({
  number: 1, sightingId: 'a', day: START, bleeding: 5, niddah: 12, length: 29, clean: 17, afterBirth: false, ...values,
});

test('a small history worked out by hand', () => {
  const s = statistics(cyclesAfter([28, 30]), { type: 'all' });
  assert.deepEqual(s.bleeding, { count: 3, average: 5, min: 5, max: 5, deviation: 0 });
  assert.deepEqual(s.niddah, { count: 3, average: 12, min: 12, max: 12, deviation: 0 });
  // Both sightings are counted: 28 days later is an interval of 29.
  assert.deepEqual(s.length, { count: 2, average: 30, min: 29, max: 31, deviation: 1 });
  assert.deepEqual(s.cycles.map((c) => daysOf(c, 'clean')), [17, 19, null]);
});

test('a birth leaves the cycle before it without a length', () => {
  const s = statistics(cyclesAfter([28, 300], 2), { type: 'all' });
  assert.deepEqual(s.cycles.map((c) => c.length), [29, null, null]);
  assert.deepEqual(s.cycles.map((c) => c.afterBirth), [false, false, true]);
});

test('ranges by dates', () => {
  const cycles = cyclesAfter([28, 28, 28]);
  const numbers = (from: string, to: string): number[] => statistics(cycles, datesRange(from, to)!).cycles.map((c) => c.number);
  assert.deepEqual(numbers('2026-02-02', '2026-03-02'), [2, 3]);
  assert.deepEqual(numbers('', '2026-02-02'), [1, 2]);
  assert.deepEqual(numbers('2026-03-02', ''), [3, 4]);
  assert.deepEqual(numbers('', ''), [1, 2, 3, 4]);
  assert.deepEqual(numbers('2026-02-02', '2026-02-02'), [2]);
  assert.equal(datesRange('2026-03-02', '2026-03-01'), null);
});

test('clean days are never shown below zero', () => {
  assert.equal(daysOf(cycle({ length: 8, clean: -4 }), 'clean'), 0);
  assert.equal(daysOf(cycle({ clean: null }), 'clean'), null);
});

test('the highest value counts only visible series', () => {
  const cycles = [cycle({}), cycle({ length: null, clean: null, bleeding: 7 })];
  assert.equal(highestOf(cycles, ['bleeding', 'length']), 28);
  assert.equal(daysOf(cycles[0]!, 'length'), 28, 'counted as doctors do');
  assert.equal(highestOf(cycles, ['bleeding']), 7);
  assert.equal(highestOf([], ['bleeding']), 0);
});

test('axis marks', () => {
  assert.deepEqual(axisTicks(0), [0, 1]);
  assert.deepEqual(axisTicks(6), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(axisTicks(12), [0, 2, 4, 6, 8, 10, 12]);
  assert.deepEqual(axisTicks(30), [0, 7, 14, 21, 28, 35]);
  assert.deepEqual(axisTicks(60), [0, 14, 28, 42, 56, 70]);
  for (let n = 1; n <= 400; n++) {
    const ticks = axisTicks(n);
    assert.ok(ticks.length <= 7 && ticks[ticks.length - 1]! >= n, String(n));
  }
});
