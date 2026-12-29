import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compute, dayFromIso, isoFromDay, minhagById } from '../engine/src/index.ts';
import { emptyData, toEvents, type AppData } from '../src/core/model.ts';
import {
  allBands, bandsOnDay, cleanDayNumber, coveredMonths, dayInfo, holidayPlace, isFuture, monthOfDay, monthRange, monthWeeks,
  shiftMonth, weekBands,
} from '../src/logic/calendar.ts';

const beitShemesh = { name: 'בית שמש', lat: 31.75, lon: 34.987, tz: 'Asia/Jerusalem' };

function sample(): AppData {
  const data = emptyData('he', structuredClone(minhagById('belz').settings));
  data.settings.location = beitShemesh;
  const cycle = (id: string, date: string, time: string, hefsek?: string) => ({
    id, date, time, location: beitShemesh, decisions: [], ...(hefsek ? { hefsek: { id: `h${id}`, date: hefsek } } : {}),
  });
  data.cycles = [cycle('a', '2026-08-05', '10:00', '2026-08-11'), cycle('b', '2026-09-03', '14:00', '2026-09-08'), cycle('c', '2026-09-28', '22:00')];
  return data;
}

test('months follow each other in both calendars and cover whole weeks', () => {
  const dec = { calendar: 'civil', year: 2026, month: 12 } as const;
  assert.deepEqual(shiftMonth(dec, 1), { calendar: 'civil', year: 2027, month: 1 });
  assert.deepEqual(shiftMonth(shiftMonth(dec, 1), -1), dec);
  const { first, last } = monthRange(dec);
  assert.deepEqual([isoFromDay(first), isoFromDay(last)], ['2026-12-01', '2026-12-31']);
  const weeks = monthWeeks(dec);
  assert.ok(weeks.every((w) => w.length === 7));
  assert.ok(weeks[0]!.includes(first) && weeks[weeks.length - 1]!.includes(last));
  const adar = monthOfDay(dayFromIso('2027-02-20'), 'hebrew');
  assert.deepEqual(adar, { calendar: 'hebrew', year: 5787, month: 12 });
  assert.deepEqual(shiftMonth(adar, 1), { calendar: 'hebrew', year: 5787, month: 13 });
  assert.deepEqual(shiftMonth(shiftMonth(adar, 1), 1), { calendar: 'hebrew', year: 5787, month: 1 });
  assert.deepEqual(coveredMonths(dec).map((m) => m.month), [9, 10]);
});

test('niddah runs from the sighting to sunset of the hefsek, and the clean days for seven days after it', () => {
  const data = sample();
  const result = compute(toEvents(data.cycles), data.settings.rules);
  const bands = allBands(data, result, dayFromIso('2026-10-01'));
  const [niddah, clean] = bands;
  assert.equal(niddah!.kind, 'niddah');
  assert.equal(niddah!.start, dayFromIso('2026-08-05') + 10 / 24);
  assert.equal(Math.floor(niddah!.end), dayFromIso('2026-08-11'));
  assert.equal(clean!.start, niddah!.end);
  assert.equal(Math.floor(clean!.end), dayFromIso('2026-08-18'));
  const open = bands.filter((b) => b.kind === 'niddah')[2]!;
  assert.equal(open.end, dayFromIso('2026-10-02'));
  assert.equal(bands.filter((b) => b.onah).length, result.expected.length);
});

test('bands in one lane never overlap', () => {
  const data = sample();
  const bands = allBands(data, compute(toEvents(data.cycles), data.settings.rules), dayFromIso('2026-10-01'));
  for (const week of monthWeeks({ calendar: 'civil', year: 2026, month: 10 })) {
    const { lanes, laneCount } = weekBands(bands, week[0]!);
    for (let lane = 0; lane < laneCount; lane++) {
      const row = lanes.filter((b) => b.lane === lane).sort((a, b) => a.from - b.from);
      for (let i = 1; i < row.length; i++) assert.ok(row[i]!.from >= row[i - 1]!.to - 1e-6);
    }
    assert.ok(lanes.every((b) => b.from >= 0 && b.to <= 7 && b.to > b.from));
  }
});

test('a day says what happened on it', () => {
  const data = sample();
  const result = compute(toEvents(data.cycles), data.settings.rules);
  assert.deepEqual(dayInfo(dayFromIso('2026-08-11'), data, result).words, ['hefsek']);
  assert.deepEqual(dayInfo(dayFromIso('2026-10-03'), data, result).words, ['hefsekPossible']);
  assert.deepEqual(dayInfo(dayFromIso('2026-10-25'), data, result).words, ['winterTime']);
  data.cycles[2]!.hefsek = { id: 'hc', date: '2026-10-04' };
  const after = compute(toEvents(data.cycles), data.settings.rules);
  assert.deepEqual(dayInfo(dayFromIso('2026-10-11'), data, after).words, ['immersion']);
  // The 27-day interval falls on the night that begins on 24 October; ovulation is 14 days earlier.
  assert.deepEqual(dayInfo(dayFromIso('2026-10-10'), data, after).words, ['ovulation']);
  assert.equal(cleanDayNumber(dayFromIso('2026-10-05'), after), 1);
  assert.equal(cleanDayNumber(dayFromIso('2026-10-12'), after), null);
  const night = after.expected[0]!;
  assert.ok(bandsOnDay(allBands(data, after, 0), night.from.day).some((b) => b.onah === night));
});

test('holidays follow the place unless chosen, and the future is judged by the clock of the place', () => {
  const data = sample();
  assert.equal(holidayPlace(data.settings), 'israel');
  assert.equal(holidayPlace({ ...data.settings, location: { ...beitShemesh, tz: 'America/New_York' } }), 'diaspora');
  assert.equal(holidayPlace({ ...data.settings, holidays: 'both' }), 'both');
  const now = Date.UTC(2026, 11, 29, 1);
  assert.equal(isFuture('2026-12-29', '02:00', 'Asia/Jerusalem', now), false);
  assert.equal(isFuture('2026-12-29', '02:00', 'America/New_York', now), true);
});
