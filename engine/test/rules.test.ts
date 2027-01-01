/** Rules that the observed cases do not reach, and the parts of the result they do not check. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  checkHefsek, checkSighting, compute, dayFromHebrew, dayFromIso, EventOrderError, formatMoment, isoFromDay, minhagById, MINHAGIM,
  onahTimes, openRules, POLICY, statistics, summarize, type EngineEvent, type EngineResult, type GeoLocation, type MinhagId,
  type MinhagSettings, type PatternAnswer, type PolicyRule, type QuestionKind,
} from '../src/index.ts';
import { cases, locations } from './cases.ts';

const place: GeoLocation = locations['beitShemesh']!;
const BASE: MinhagSettings = cases[0]!.settings;

class Story {
  events: EngineEvent[] = [];
  settings: MinhagSettings;
  constructor(settings: Partial<MinhagSettings> = {}) {
    this.settings = { ...BASE, ...settings };
  }
  sight(date: string, time = '10:00', birth = false): this {
    this.events.push({
      type: 'sighting', id: `s${date}`, date, time, location: place, ...(birth ? { birthOrMiscarriageSincePrevious: true } : {}),
    });
    return this;
  }
  hefsek(date: string): this {
    this.events.push({ type: 'hefsek', id: `h${date}`, date });
    return this;
  }
  answer(question: QuestionKind, answer: PatternAnswer): this {
    const open = this.result().questions.find((q) => q.kind === question);
    assert.ok(open, `no open question "${question}"`);
    this.events.push({ type: 'patternDecision', id: `d${this.events.length}`, question, pattern: open.key, answer });
    return this;
  }
  result(manualMode = false): EngineResult {
    return compute(this.events, this.settings, { manualMode });
  }
  rows(kind?: string): string[] {
    return this.result()
      .expected.filter((o) => !kind || o.kind === kind)
      .map((o) => `${o.kind}${o.orZarua ? '*' : ''} ${formatMoment(o.from).slice(0, 10)}`);
  }
}

const kinds = (s: Story): string[] => [...new Set(s.result().expected.map((o) => o.kind))].sort();

/** Runs a check with one policy value changed, and always restores it. */
function withPolicy(key: keyof typeof POLICY, value: unknown, run: () => void): void {
  const entry = POLICY[key] as PolicyRule<unknown>;
  const original = entry.value;
  entry.value = value;
  try {
    run();
  } finally {
    entry.value = original;
  }
}

test('an empty history asks for a sighting and shows nothing', () => {
  const r = compute([], BASE);
  assert.deepEqual(r.next, { action: 'sighting', afterSunsetOf: null });
  assert.deepEqual([r.expected, r.questions, r.immersion, r.ovulationDay, r.fixed], [[], [], null, null, null]);
});

test('the earliest hefsek is counted from the halachic day of the sighting', () => {
  const day = new Story().sight('2026-08-05', '00:10').result();
  assert.equal(day.next.action === 'hefsek' && isoFromDay(day.next.earliestDay), '2026-08-09');
  const night = new Story().sight('2026-09-28', '22:00').result();
  assert.equal(night.next.action === 'hefsek' && isoFromDay(night.next.earliestDay), '2026-10-03');
  const four = new Story({ earliestHefsekDay: 4 }).sight('2026-08-05', '00:10').result();
  assert.equal(four.next.action === 'hefsek' && isoFromDay(four.next.earliestDay), '2026-08-08');
  assert.equal(checkHefsek(day, dayFromIso('2026-08-09')), 'ok');
  assert.equal(checkHefsek(day, dayFromIso('2026-08-08')), 'needsOverride');
  assert.equal(checkHefsek(day, dayFromIso('2026-08-05')), 'needsOverride');
  assert.equal(checkHefsek(day, dayFromIso('2026-08-04')), 'tooEarly');
});

test('a new sighting is possible after sunset of the later of the hefsek and the sixth day after the sighting', () => {
  const observed: [string, string, string, string][] = [
    ['2026-08-05', '10:00', '2026-08-11', '2026-08-11'],
    ['2026-09-28', '22:00', '2026-10-04', '2026-10-05'],
    ['2026-04-27', '10:00', '2026-05-01', '2026-05-03'],
  ];
  for (const [date, time, hefsek, after] of observed) {
    const r = new Story().sight(date, time).hefsek(hefsek).result();
    assert.equal(r.next.action === 'sighting' && isoFromDay(r.next.afterSunsetOf!), after);
    assert.equal(checkSighting(r, after, '12:00', place), 'tooEarly');
    assert.equal(checkSighting(r, after, '23:00', place), 'ok');
  }
});

test('events out of order are refused with the event that caused it', () => {
  const twice = new Story().sight('2026-08-05').hefsek('2026-08-11').hefsek('2026-08-12');
  assert.throws(() => twice.result(), (e) => e instanceof EventOrderError && e.eventId === 'h2026-08-12');
  assert.throws(() => new Story().hefsek('2026-08-11').result(), EventOrderError);
  assert.throws(() => new Story().sight('2026-08-05').sight('2026-08-01').result(), EventOrderError);
  assert.throws(() => new Story().sight('2026-08-05').hefsek('2026-08-04').result(), EventOrderError);
  const late = new Story().sight('2026-08-05').hefsek('2026-09-10').sight('2026-09-03');
  assert.throws(() => late.result(), (e) => e instanceof EventOrderError && e.eventId === 's2026-09-03');
  assert.throws(() => new Story().sight('2026-08-05').hefsek('2026-09-03').sight('2026-09-03').result(), EventOrderError);
});

test('ovulation is 14 days before the civil date on which the last interval onah begins', () => {
  const r = new Story().sight('2026-08-05').hefsek('2026-08-11').sight('2026-09-03', '14:00').result();
  assert.equal(isoFromDay(r.ovulationDay!), '2026-09-18');
  const night = new Story().sight('2026-08-05').hefsek('2026-08-11').sight('2026-09-03', '22:00').result();
  // Interval 31, night of 4 October, which begins on the evening of 3 October... 14 days earlier.
  const onah = night.expected.find((o) => o.kind === 'interval' && !o.orZarua)!;
  assert.equal(night.ovulationDay, onah.from.day - 14);
  assert.equal(new Story().sight('2026-08-05').result().ovulationDay, null);
  for (const [second, interval, shown] of [['2026-08-21', 17, false], ['2026-08-22', 18, true]] as const) {
    const short = new Story().sight('2026-08-05').hefsek('2026-08-10').sight(second).result();
    assert.equal(short.cycles[1]!.intervalDays, interval);
    assert.equal(short.ovulationDay !== null, shown);
  }
});

test('the 30th before a short month is dropped, or moves to the first of the following month', () => {
  // 30 Kislev 5788; Tevet has 29 days.
  const dropped = new Story().sight('2027-12-30');
  assert.deepEqual(dropped.rows('dayOfMonth'), []);
  const moved = new Story({ day30InShortMonth: 'firstOfFollowingMonth', orZarua: 'none' }).sight('2027-12-30');
  assert.deepEqual(moved.rows('dayOfMonth'), ['dayOfMonth 2028-01-29']);
});

test('or zarua only before the fixed veset leaves the ordinary vesatot without it', () => {
  const s = new Story({ orZarua: 'fixedVesetOnly' }).sight('2026-08-05').hefsek('2026-08-11').sight('2026-09-03');
  assert.ok(s.result().expected.length > 0);
  assert.ok(s.result().expected.every((o) => !o.orZarua));
});

const equalIntervals = (): Story =>
  new Story()
    .sight('2026-02-02').hefsek('2026-02-08')
    .sight('2026-03-01').hefsek('2026-03-07')
    .sight('2026-03-28').hefsek('2026-04-03')
    .sight('2026-04-24');

test('a rejected pattern is not asked about again in the same run, but a new full run is', () => {
  const s = equalIntervals().answer('establish', 'reject').hefsek('2026-04-30').sight('2026-05-21');
  assert.deepEqual(s.result().questions, []);
  s.hefsek('2026-05-27').sight('2026-06-20').hefsek('2026-06-26');
  s.sight('2026-07-17').hefsek('2026-07-23').sight('2026-08-13').hefsek('2026-08-19');
  assert.deepEqual(s.result().questions, []);
  s.sight('2026-09-09');
  assert.deepEqual(s.result().questions.map((q) => q.kind), ['establish']);
  withPolicy('rejectionScope', 'forever', () => assert.deepEqual(s.result().questions, []));
});

test('an active fixed veset replaces the ordinary vesatot, and a matching sighting keeps it that way', () => {
  const s = equalIntervals().answer('establish', 'accept');
  assert.deepEqual(s.rows(), ['fixed* 2026-05-20', 'fixed 2026-05-21']);
  s.hefsek('2026-04-30').sight('2026-05-21');
  assert.deepEqual(s.rows(), ['fixed* 2026-06-16', 'fixed 2026-06-17']);
  assert.deepEqual(s.result().questions, []);
});

test('after a deviation the count of empty passes starts over when a sighting matches', () => {
  const s = equalIntervals().answer('establish', 'accept').hefsek('2026-04-30');
  s.sight('2026-05-26').hefsek('2026-06-01'); // passed once
  assert.equal(s.result().fixed!.emptyPasses, 1);
  s.sight('2026-06-15').hefsek('2026-06-21'); // early: not a pass
  assert.equal(s.result().fixed!.emptyPasses, 1);
  s.sight('2026-07-12'); // 28 days: matches
  assert.equal(s.result().fixed!.emptyPasses, 0);
});

test('three empty passes suggest dormancy; keeping it active asks again after the next pass', () => {
  const s = equalIntervals().answer('establish', 'accept').hefsek('2026-04-30');
  s.sight('2026-05-26').hefsek('2026-06-01').sight('2026-06-29').hefsek('2026-07-05').sight('2026-08-01');
  assert.equal(s.result().fixed!.emptyPasses, 3);
  s.answer('suggestDormant', 'keepActive');
  assert.deepEqual(s.result().questions.filter((q) => q.kind === 'suggestDormant'), []);
  assert.ok(s.rows('fixed').length > 0);
  s.hefsek('2026-08-07').sight('2026-09-05');
  assert.ok(s.result().questions.some((q) => q.kind === 'suggestDormant'));
  s.answer('suggestDormant', 'makeDormant');
  assert.deepEqual(s.rows('fixed'), []);
  assert.ok(s.rows('onahBeinonit').length > 0);
});

test('a dormant veset comes back when accepted, and stays dormant when refused', () => {
  const dormant = (): Story =>
    equalIntervals().answer('establish', 'accept').hefsek('2026-04-30')
      .sight('2026-05-26').hefsek('2026-06-01').sight('2026-06-29').hefsek('2026-07-05').sight('2026-08-01')
      .answer('suggestDormant', 'makeDormant').hefsek('2026-08-07').sight('2026-08-28');
  const back = dormant().answer('matchesDormant', 'accept');
  assert.equal(back.result().fixed!.state, 'active');
  assert.deepEqual(back.rows(), ['fixed* 2026-09-23', 'fixed 2026-09-24']);
  const refused = dormant().answer('matchesDormant', 'reject');
  assert.equal(refused.result().fixed!.state, 'dormant');
  assert.deepEqual(refused.result().questions.filter((q) => q.kind === 'matchesDormant'), []);
});

test('an answer that no longer has a question, after an edit, is ignored', () => {
  const s = equalIntervals().answer('establish', 'accept');
  const edited = s.events.map((e) => (e.id === 's2026-03-28' && e.type === 'sighting' ? { ...e, date: '2026-03-29' } : e));
  const r = compute(edited, BASE);
  assert.equal(r.fixed, null);
  assert.ok(r.expected.some((o) => o.kind === 'onahBeinonit'));
});

test('a fixed Hebrew date shows the next occurrence, and skips a month that lacks the date', () => {
  // 26 Tevet, 26 Shevat, 26 Adar I.
  const s = new Story({ orZarua: 'none' })
    .sight('2027-01-05').hefsek('2027-01-11').sight('2027-02-03').hefsek('2027-02-09').sight('2027-03-05')
    .answer('establish', 'accept');
  assert.deepEqual(s.rows(), ['fixed 2027-04-04']);
  // 30 Tishrei, 30 Cheshvan, 30 Kislev 5788; Tevet has 29 days, so the next one is 30 Shevat.
  const last = new Story({ orZarua: 'none' });
  for (const [month, days] of [[7, 5], [8, 5], [9, 0]] as const) {
    const day = dayFromHebrew(5788, month, 30);
    last.sight(isoFromDay(day));
    if (days) last.hefsek(isoFromDay(day + days));
  }
  last.answer('establish', 'accept');
  assert.deepEqual(last.rows('fixed'), [`fixed ${isoFromDay(dayFromHebrew(5788, 11, 30))}`]);
});

test('a fixed date that falls within the days of niddah gives way to the next one', () => {
  const s = new Story({ orZarua: 'none' })
    .sight('2026-10-23').hefsek('2026-10-28').sight('2026-11-22').hefsek('2026-11-27').sight('2026-12-22')
    .answer('establish', 'accept').hefsek('2026-12-27').sight('2027-01-18');
  assert.deepEqual(s.rows('fixed'), ['fixed 2027-02-19']);
  assert.deepEqual(s.hefsek('2027-01-23').rows('fixed'), ['fixed 2027-02-19']);
});

test('after a deviation and a return, only the vesatot of the deviating sighting remain, until uprooted', () => {
  const s = new Story({ orZarua: 'none', shortUprootsLong: 'yes' });
  let day = dayFromIso('2026-01-05');
  const next = (gap: number): void => {
    s.hefsek(isoFromDay(day + 5));
    day += gap;
    s.sight(isoFromDay(day));
  };
  s.sight(isoFromDay(day));
  for (let i = 0; i < 3; i++) next(27);
  s.answer('establish', 'accept');
  next(30);
  assert.deepEqual(kinds(s), ['dayOfMonth', 'fixed', 'interval']);
  next(27);
  assert.deepEqual(kinds(s), ['dayOfMonth', 'fixed']);
  const left = s.result().expected.find((o) => o.kind === 'dayOfMonth')!;
  assert.ok(left.policies.includes('ordinaryVesatotStayAfterReturnToFixed'));
  assert.ok(left.reasons.every((r) => r.rule === 'dayOfMonth' && r.sightingId === `s${isoFromDay(day - 27)}`));
  for (let i = 0; i < 11; i++) next(27);
  assert.deepEqual(kinds(s), ['fixed']);
});

test('weekly occurrences: a passed one leaves the list, and the list is never left empty', () => {
  const s = new Story({ orZarua: 'none' })
    .sight('2026-08-04').hefsek('2026-08-10').sight('2026-09-01').hefsek('2026-09-07').sight('2026-09-29')
    .answer('establish', 'accept');
  assert.deepEqual(s.rows('fixed'), ['fixed 2026-10-27', 'fixed 2026-11-24', 'fixed 2026-12-22']);
  s.hefsek('2026-10-05').sight('2026-11-01');
  assert.deepEqual(s.rows('fixed'), ['fixed 2026-11-24', 'fixed 2026-12-22']);
  s.hefsek('2026-11-07').sight('2026-12-25');
  assert.deepEqual(s.rows('fixed'), ['fixed 2027-01-19', 'fixed 2027-02-16', 'fixed 2027-03-16']);
});

test('manual mode calculates no onot and asks nothing, but still counts the clean days', () => {
  const s = equalIntervals().hefsek('2026-04-30');
  const r = s.result(true);
  assert.deepEqual([r.expected, r.questions, r.ovulationDay], [[], [], null]);
  assert.equal(isoFromDay(r.immersion!.eveningDay), '2026-05-07');
});

test('the immersion moves on until a night that is allowed', () => {
  // A veset night right after Yom Kippur: 21 and 22 September 2026.
  const s = new Story({ orZarua: 'none', onahBeinonitLength: 'sameOnahOnly' }).sight('2026-08-23', '22:00').hefsek('2026-09-13');
  const { immersion } = s.result();
  assert.deepEqual(immersion!.postponed.map((p) => [isoFromDay(p.eveningDay), p.reason]), [
    ['2026-09-20', 'yomKippur'], ['2026-09-21', 'expectedOnah'], ['2026-09-22', 'expectedOnah'],
  ]);
  assert.equal(isoFromDay(immersion!.eveningDay), '2026-09-23');
});

test('statistics follow the documented definitions', () => {
  const r = new Story()
    .sight('2026-08-05').hefsek('2026-08-11')
    .sight('2026-09-03').hefsek('2026-09-08')
    .sight('2026-10-20', '10:00', true).hefsek('2026-10-26')
    .sight('2026-11-20').result();
  const s = statistics(r.cycles, { type: 'all' });
  assert.deepEqual(s.cycles.map((c) => [c.bleeding, c.niddah, c.length, c.clean]), [
    [7, 14, 30, 16], [6, 13, null, null], [7, 14, 32, 18], [null, null, null, null],
  ]);
  assert.deepEqual(s.length, { count: 2, average: 31, min: 30, max: 32, deviation: 1 });
  assert.deepEqual(summarize([1, 2, 4]), { count: 3, average: 2.3, min: 1, max: 4, deviation: 1.2 });
  assert.equal(statistics(r.cycles, { type: 'dates', from: dayFromIso('2026-09-01'), to: dayFromIso('2026-10-01') }).cycles.length, 1);
  const [from, to] = [dayFromIso('2026-08-05'), dayFromIso('2026-09-03')];
  assert.equal(statistics(r.cycles, { type: 'dates', from, to }).cycles.length, 2);
  assert.equal(statistics(r.cycles, { type: 'dates', from: from + 1, to: to - 1 }).cycles.length, 0);
  assert.equal(statistics([], { type: 'last10' }).length, null);
  // An evening sighting is found by the date that was written, not by the halachic day it belongs to.
  const evening = new Story().sight('2026-08-05', '21:00').result().cycles;
  assert.equal(isoFromDay(evening[0]!.day), '2026-08-06');
  assert.equal(statistics(evening, { type: 'dates', from, to: from }).cycles.length, 1);
  const many = new Story();
  for (let i = 0, day = dayFromIso('2026-01-05'); i < 13; i++, day += 27) many.sight(isoFromDay(day)).hefsek(isoFromDay(day + 5));
  assert.deepEqual(statistics(many.result().cycles, { type: 'last10' }).cycles.map((c) => c.number), [4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
});

test('the ready-made customs equal the table in the rules document', () => {
  const file = readFileSync(new URL('../rules/2-כללי-חישוב.md', import.meta.url), 'utf8');
  const section = file.slice(file.indexOf('## 8.'), file.indexOf('## 9.'));
  const rows = section.split('\n').filter((l) => l.startsWith('| ')).slice(1)
    .map((l) => l.split('|').slice(2, -1).map((x) => x.trim()));
  assert.equal(rows.length, MINHAGIM.length);
  const columns: [keyof MinhagSettings, Record<string, unknown>][] = [
    ['orZarua', { 'לא': 'none', 'אחרון': 'lastCycleOnly', 'הכול': 'includingCarriedIntervals' }],
    ['earliestHefsekDay', { 5: 5, 4: 4 }],
    ['onahBeinonitDays', { 30: [30], '30+31': [30, 31] }],
    ['onahBeinonitLength', { 'חצי': 'sameOnahOnly', 'שלם': 'fullDay' }],
    ['day30InShortMonth', { 'ר״ח': 'firstOfFollowingMonth', 'לא': 'notObserved' }],
    ['carryDayOfMonth', { 'כן': true, 'לא': false }],
    ['shortUprootsLong', { 'כן': 'yes', 'לא': 'no', 'עד 3': 'lastThreeIntervalsOnly' }],
    ['intervalCount', { 'ימים': 'daysInclusive', 'עונות': 'onotFromHefsek' }],
  ];
  rows.forEach((cells, i) => {
    const minhag = MINHAGIM[i]!;
    columns.forEach(([key, words], n) => {
      const cell = cells[n]!.replace(' [ה]', '');
      if (cell.startsWith('בחירה') || cell.includes('/')) {
        assert.ok((minhag.choices[key]?.length ?? 0) > 1 && minhag.unconfirmed?.[key], `${minhag.id}: ${key} is a choice with an unknown default`);
      } else {
        assert.deepEqual(minhag.settings[key], words[cell], `${minhag.id}: ${key}`);
        assert.equal(minhag.choices[key], undefined, `${minhag.id}: ${key}`);
      }
    });
  });
});

test('the ready-made customs hold the values that were read from the source app', () => {
  for (const c of cases) {
    if (!c.preset) continue;
    const minhag = minhagById(c.preset as MinhagId);
    for (const key of Object.keys(c.settings) as (keyof MinhagSettings)[]) {
      const allowed: unknown[] = [minhag.settings[key], ...((minhag.choices[key] as unknown[] | undefined) ?? [])];
      assert.ok(
        allowed.some((v) => JSON.stringify(v) === JSON.stringify(c.settings[key])),
        `${c.id}: ${key} = ${JSON.stringify(c.settings[key])}, table allows ${JSON.stringify(allowed)}`,
      );
    }
  }
});

test('custom onot take their hours from the location', () => {
  const t = onahTimes(dayFromIso('2026-09-03'), 'night', place);
  assert.equal(formatMoment(t.from).slice(0, 10), '2026-09-02');
  assert.equal(formatMoment(t.to).slice(0, 10), '2026-09-03');
});

test('every open rule says what it is, where it comes from and how sure it is', () => {
  for (const { key, rule } of openRules()) {
    assert.ok(rule.note.length > 10, key);
    assert.match(rule.rule, /^\d/, key);
    assert.ok(rule.confidence !== 'confirmed' || rule.rabbi.length > 0, `${key} is confirmed and has no question`);
  }
  const asked = new Set(openRules().flatMap(({ rule }) => rule.rabbi));
  for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) assert.ok(asked.has(n), `question ${n} has no place in the policy`);
});
