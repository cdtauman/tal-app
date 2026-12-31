import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compute, dayFromIso, isoFromDay, minhagById, onahIndex, onahOfTime } from '../engine/src/index.ts';
import { BLOCKING, historyProblems, pastImmersions } from '../src/core/history.ts';
import { emptyData, toEvents, type AppData } from '../src/core/model.ts';
import {
  allBands, allPassed, bandsOnDay, cleanDayNumber, coveredMonths, dayInfo, headline, holidayPlace, isFuture, monthOfDay, monthRange, monthWeeks,
  gridNote, separations, shiftMonth, startOfPart, weekBands,
} from '../src/logic/calendar.ts';
import { sightingDateText } from '../src/logic/explain.ts';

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
  assert.equal(bands.flatMap((b) => b.separation?.onot ?? []).length, result.expected.length);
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

test('times of separation are joined only where nothing is between them, and no onah is lost', () => {
  for (const [date, time, hefsek] of [['2026-12-06', '01:30', '2026-12-17'], ['2026-12-06', '10:00', '2026-12-17'], ['2026-11-26', '20:00', '2026-12-02']] as const) {
    for (const id of ['willig', 'forst', 'chabad1', 'belz', 'ger', 'satmar', 'ovadiaYosef', 'bukharian'] as const) {
      const data = sample();
      data.settings.rules = structuredClone(minhagById(id).settings);
      data.cycles[2]!.hefsek = { id: 'hc', date: '2026-10-04' };
      data.cycles.push({ id: 'z', date, time, location: beitShemesh, decisions: [], hefsek: { id: 'hz', date: hefsek } });
      const { expected } = compute(toEvents(data.cycles), data.settings.rules);
      const joined = separations(expected);
      // Exactly the same nights and days, before and after.
      const halves = (list: readonly { first: number; last: number }[]) =>
        [...new Set(list.flatMap((x) => Array.from({ length: x.last - x.first + 1 }, (_, i) => x.first + i)))].sort((a, b) => a - b);
      assert.deepEqual(halves(joined), halves(expected));
      assert.equal(joined.flatMap((s) => s.onot).length, expected.length);
      joined.forEach((s, i) => {
        assert.equal(s.from.instant, Math.min(...s.onot.map((o) => o.from.instant)));
        assert.equal(s.to.instant, Math.max(...s.onot.map((o) => o.to.instant)));
        if (i > 0) assert.ok(s.first > joined[i - 1]!.last + 1);
      });
    }
  }
});

test('a day in the grid has one thing written on it, and a long holiday is written on its first day', () => {
  const data = sample();
  const result = compute(toEvents(data.cycles), data.settings.rules);
  const info = (date: string) => dayInfo(dayFromIso(date), data, result);
  assert.deepEqual(gridNote(info('2026-08-11'), info('2026-08-10')), { word: 'hefsek' });
  const first = gridNote(info('2026-12-05'), info('2026-12-04'));
  assert.ok(first && 'holiday' in first);
  assert.equal(gridNote(info('2026-12-07'), info('2026-12-06')), null);
  assert.equal(gridNote(info('2026-10-25'), info('2026-10-24')), null);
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
  assert.ok(bandsOnDay(allBands(data, after, 0), night.from.day).some((b) => b.separation?.onot.includes(night)));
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

test('a sighting on or before the day of the hefsek before it is refused, and a close one only gets a warning', () => {
  const types = (change: (d: AppData) => void): string[] => {
    const data = sample();
    change(data);
    return historyProblems(data.cycles, data.settings.rules).map((p) => `${p.type}:${p.cycleId}`);
  };
  assert.deepEqual(types(() => undefined), []);
  assert.deepEqual(types((d) => { d.cycles[0]!.hefsek!.date = '2026-09-03'; }), ['sightingBeforeHefsek:b']);
  assert.ok(BLOCKING.includes('sightingBeforeHefsek'));
  // The evening before belongs to the same halachic day as the hefsek's daytime.
  assert.deepEqual(types((d) => { d.cycles[0]!.hefsek!.date = '2026-09-03'; d.cycles[1]!.time = '21:00'; }), []);
  const close = types((d) => { d.cycles = [d.cycles[0]!, { ...d.cycles[1]!, date: '2026-08-10' }]; delete d.cycles[0]!.hefsek; });
  assert.ok(close.includes('sightingTooEarly:b') && !BLOCKING.includes('sightingTooEarly'));
});

test('once every calculated onah is over the calendar says so', () => {
  const data = sample();
  const result = compute(toEvents(data.cycles), data.settings.rules);
  assert.equal(allPassed(result, { day: dayFromIso('2026-10-01'), minutes: 0 }), false);
  assert.equal(allPassed(result, { day: dayFromIso('2027-06-01'), minutes: 0 }), true);
  assert.equal(allPassed(compute([], data.settings.rules), { day: dayFromIso('2027-06-01'), minutes: 0 }), false);
});

test('an explanation names a sighting by the date that was written, and says when it was in the evening', () => {
  const data = sample();
  const { cycles } = compute(toEvents(data.cycles), data.settings.rules);
  assert.equal(sightingDateText(cycles[1]!, 'he'), '3 בספטמבר 2026 (כ״א באלול)');
  assert.equal(sightingDateText(cycles[2]!, 'he'), '28 בספטמבר 2026 בערב (י״ח בתשרי)');
  assert.equal(sightingDateText(cycles[2]!, 'en').startsWith('28 September 2026 in the evening ('), true);
});

test('the top of the calendar says one thing: what can be recorded, then the immersion, then the onah that is now or next', () => {
  const data = sample();
  const at = (cycles: AppData['cycles'], date: string, minutes = 600) =>
    headline(compute(toEvents(cycles), data.settings.rules), { day: dayFromIso(date), minutes });
  assert.deepEqual(at([], '2026-09-01'), { type: 'welcome' });

  // Without a hefsek: the first day it may be recorded, and once that day has come, today.
  const waiting = at(data.cycles, '2026-09-29');
  assert.equal(waiting.type, 'hefsek');
  if (waiting.type === 'hefsek') {
    assert.equal(waiting.day, waiting.from);
    const later = at(data.cycles, '2026-10-20');
    assert.deepEqual(later, { type: 'hefsek', from: waiting.from, day: dayFromIso('2026-10-20') });
  }

  const recorded = data.cycles.slice(0, 2);
  const result = compute(toEvents(recorded), data.settings.rules);
  const evening = result.immersion!.eveningDay;
  // On a clean day: which one it is, and the immersion night. On that evening: the immersion first.
  assert.deepEqual(at(recorded, '2026-09-09'), { type: 'clean', day: dayFromIso('2026-09-09'), n: 1, evening });
  assert.deepEqual(at(recorded, '2026-09-08'), { type: 'immersion', day: evening });
  const tonight = at(recorded, isoFromDay(evening), 1439);
  assert.equal(tonight.type, 'immersionTonight');

  const minute = (m: { day: number; minutes: number }) => m.day * 1440 + m.minutes;
  const after = [...result.expected].filter((o) => o.from.day > evening + 1).sort((a, b) => minute(a.from) - minute(b.from));
  const first = after[0]!;
  const next = headline(result, { day: evening + 1, minutes: 0 });
  assert.ok(next.type === 'nextOnah' || next.type === 'onahToday');
  const during = headline(result, first.from);
  assert.ok(during.type === 'onahToday' && during.onot.includes(first));
  const last = Math.max(...result.expected.map((o) => o.to.day));
  assert.deepEqual(headline(result, { day: last + 1, minutes: 0 }), { type: 'immersionPassed', day: evening });
});

test('without a custom the calendar says only the date where a hefsek would depend on one', () => {
  const data = sample();
  const result = compute(toEvents(data.cycles), data.settings.rules);
  const day = dayFromIso('2026-10-05');
  assert.deepEqual(headline(result, { day, minutes: 600 }, false, true), { type: 'today', day });
  if (result.next.action !== 'hefsek') assert.fail();
  const first = result.next.earliestDay;
  assert.ok(dayInfo(first, data, result).words.includes('hefsekPossible'));
  data.settings.minhagPending = true;
  assert.ok(!dayInfo(first, data, result).words.includes('hefsekPossible'));
});

test('the immersion night of an earlier cycle stays, unless the next sighting came before it', () => {
  const data = sample();
  const past = pastImmersions(data.cycles, data.settings.rules, false);
  assert.deepEqual([...past.keys()], ['a', 'b']);
  assert.equal(past.get('a'), compute(toEvents(data.cycles.slice(0, 1)), data.settings.rules).immersion!.eveningDay);
  const result = compute(toEvents(data.cycles), data.settings.rules);
  assert.ok(dayInfo(past.get('a')!, data, result, past).words.includes('immersion'));
  const early = structuredClone(data.cycles);
  early[1]!.date = '2026-08-17';
  assert.ok(!pastImmersions(early.slice(0, 2), data.settings.rules, false).has('a'));
});

test('a part of the day stands for an hour inside the same onah', () => {
  const day = dayFromIso('2026-08-05');
  for (const [part, onah] of [
    ['beforeSunrise', onahIndex(day, 'night')], ['day', onahIndex(day, 'day')], ['afterSunset', onahIndex(day + 1, 'night')],
  ] as const) {
    assert.equal(onahOfTime(day, startOfPart(part, day, beitShemesh)!, beitShemesh), onah, part);
  }
});

test('days without a hefsek are marked as going on, only today and only until a hefsek or a new sighting', () => {
  const data = sample();
  const today = dayFromIso('2026-10-01');
  const result = compute(toEvents(data.cycles), data.settings.rules);
  const niddah = allBands(data, result, today).filter((b) => b.kind === 'niddah');
  assert.deepEqual(niddah.map((b) => b.ongoing ?? false), [false, false, true]);
  const words = (iso: string) => dayInfo(dayFromIso(iso), data, result, new Map(), today).words;
  assert.ok(words('2026-10-01').includes('ongoing'));
  assert.ok(!words('2026-09-30').includes('ongoing') && !words('2026-10-02').includes('ongoing'));
  data.cycles[2]!.hefsek = { id: 'hc', date: '2026-10-04' };
  const closed = compute(toEvents(data.cycles), data.settings.rules);
  assert.ok(!dayInfo(today, data, closed, new Map(), today).words.includes('ongoing'));
  assert.ok(allBands(data, closed, today).every((b) => !b.ongoing));
});
