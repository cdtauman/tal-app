import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayFromIso, minhagById } from '../engine/src/index.ts';
import { computeHistory } from '../src/core/history.ts';
import { DEFAULT_LOCATION, emptyData, type AppData, type StoredCycle } from '../src/core/model.ts';
import { momentBrief } from '../src/i18n/dates.ts';
import { calendarFile, history, historyCsv, nothingToSay, partnerMessage, readDate, readHistory, readTime, summary } from '../src/logic/exports.ts';

const today = dayFromIso('2026-12-29');
const all = { from: dayFromIso('2026-01-01'), to: dayFromIso('2027-01-01') };

function sample(): AppData {
  const data = emptyData('he', structuredClone(minhagById('willig').settings));
  data.settings.minhag = 'willig';
  const cycle = (id: string, date: string, hefsek: string, extra: Partial<StoredCycle> = {}): StoredCycle => ({
    id, date, time: '09:00', location: DEFAULT_LOCATION, decisions: [], hefsek: { id: `h${id}`, date: hefsek }, ...extra,
  });
  data.cycles = [
    cycle('a', '2026-10-20', '2026-10-25'),
    cycle('b', '2026-11-16', '2026-11-21', { note: 'סוד <b>"פרטי"</b>, =1+1' }),
    cycle('c', '2026-12-21', '2026-12-25', { birth: true }),
  ];
  data.observations = [{ id: 'o', date: '2026-12-27', type: 'question', text: 'שאלה פתוחה', answered: false }];
  return data;
}
/** The same without a birth before the last sighting: after one there is no immersion to write about (see immersion.test.ts). */
function ordinary(): AppData {
  const data = sample();
  for (const c of data.cycles) delete c.birth;
  return data;
}
const run = (data: AppData) => computeHistory(data.cycles, data.settings.rules, false).result;

test('personal notes and questions stay out unless they were chosen', () => {
  const data = sample();
  const result = run(data);
  for (const format of ['text', 'html'] as const) {
    const closed = history(data, result, today, { range: all, notes: false }, format)
      + summary(data, result, today, { range: all, notes: false, questions: false }, format);
    assert.ok(!closed.includes('סוד') && !closed.includes('שאלה פתוחה'));
  }
  assert.ok(!historyCsv(data, { range: all, notes: false }).includes('סוד'));
  const open = summary(data, result, today, { range: all, notes: true, questions: true }, 'text');
  assert.ok(open.includes('סוד') && open.includes('שאלה פתוחה'));
});

test('only the chosen range is written', () => {
  const data = sample();
  const range = { from: dayFromIso('2026-11-01'), to: dayFromIso('2026-11-30') };
  const text = history(data, run(data), today, { range, notes: false }, 'text');
  assert.ok(text.includes('16.11.2026') && !text.includes('20.10.2026') && !text.includes('21.12.2026'));
  assert.equal(historyCsv(data, { range, notes: false }).trim().split('\r\n').length, 2);
});

test('what the user typed cannot become markup in a printed page', () => {
  const data = sample();
  const html = history(data, run(data), today, { range: all, notes: true }, 'html');
  assert.ok(!html.includes('<b>') && html.includes('&lt;b&gt;'));
  assert.ok(html.includes('dir="rtl"'));
});

test('a table file comes back exactly as it was', () => {
  const data = sample();
  const back = readHistory(historyCsv(data, { range: all, notes: true }), { ...DEFAULT_LOCATION, name: 'אחר' });
  assert.deepEqual(back.problems, []);
  const strip = (list: StoredCycle[]) => list.map(({ id: _i, hefsek, ...c }) => ({ ...c, hefsek: hefsek?.date }));
  assert.deepEqual(strip(back.cycles), strip(data.cycles));
});

test('a note that starts like a formula is neutral in the file and whole again after reading', () => {
  const data = sample();
  data.cycles[0]!.note = '=HYPERLINK("x")';
  const csv = historyCsv(data, { range: all, notes: true });
  assert.ok(!/(^|,)"?=/m.test(csv));
  assert.equal(readHistory(csv, DEFAULT_LOCATION).cycles[0]!.note, '=HYPERLINK("x")');
});

test('typed lines are read, and doubtful ones are reported instead of guessed', () => {
  const { cycles, problems } = readHistory('20.10.2026 9:30 25.10.2026\n16/11/26 20:15\n\n31.2.2026 10:00\n5.12.2026\n6.12.2026 10:00 40.1.2026', DEFAULT_LOCATION);
  assert.deepEqual(cycles.map((c) => [c.date, c.time, c.hefsek?.date]), [
    ['2026-10-20', '09:30', '2026-10-25'], ['2026-11-16', '20:15', undefined],
  ]);
  assert.deepEqual(problems.map((p) => [p.line, p.type]), [[4, 'date'], [5, 'time'], [6, 'hefsek']]);
  assert.equal(readDate('2026-02-30'), null);
  assert.equal(readTime('24:00'), null);
});

test('the calendar file holds only what was chosen, in neutral words', () => {
  const data = ordinary();
  const result = run(data);
  const now = Date.UTC(2026, 11, 29);
  const file = calendarFile(data, result, { day: today, minutes: 0 }, { hefsek: true, immersion: true, onot: true, discreet: true }, now);
  assert.ok(file.startsWith('BEGIN:VCALENDAR\r\n') && file.endsWith('END:VCALENDAR\r\n'));
  for (const real of ['טבילה', 'עונת', 'וסת', 'הפסק', 'בינונית', 'הפלגה']) assert.ok(!file.includes(real), real);
  assert.ok(file.includes(`DTSTART;VALUE=DATE:20270101`));
  assert.ok(file.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  const none = calendarFile(data, result, { day: today, minutes: 0 }, { hefsek: false, immersion: false, onot: false, discreet: true }, now);
  assert.ok(!none.includes('VEVENT'));
});

test('a message to a partner holds one line for each chosen thing', () => {
  const data = ordinary();
  const result = run(data);
  assert.equal(partnerMessage(data, result, { day: today, minutes: 0 }, { hefsek: false, immersion: true, onot: false, discreet: false }).split('\n').filter(Boolean).length, 1);
  assert.equal(partnerMessage(data, result, { day: today, minutes: 0 }, { hefsek: false, immersion: false, onot: false, discreet: false }), '');
});

test('an hour that is not known is said to be so, and comes back from the table file the same', () => {
  const data = sample();
  Object.assign(data.cycles[0]!, { time: '00:00', partOnly: 'beforeSunrise' });
  const text = history(data, run(data), today, { range: all, notes: false }, 'text');
  assert.ok(text.includes('השעה לא ידועה') && !text.includes('00:00'));
  const csv = historyCsv(data, { range: all, notes: false });
  assert.ok(!csv.includes('00:00'));
  const back = readHistory(csv, DEFAULT_LOCATION).cycles[0]!;
  assert.deepEqual([back.time, back.partOnly], ['00:00', 'beforeSunrise']);
});

test('the message to a partner writes a date once, in neutral words or in her own', () => {
  const data = ordinary();
  const onot = { hefsek: false, immersion: true, onot: true, discreet: true };
  const text = partnerMessage(data, run(data), { day: today, minutes: 0 }, onot);
  for (const real of ['טבילה', 'עונת', 'וסת', 'הפסק', 'בינונית', 'הפלגה']) assert.ok(!text.includes(real), real);
  assert.match(text, /סוף הספירה: /);
  assert.ok(text.split('\n').some((l) => /^שומרים מרחק: יום \S+, \d+ ב\S+, \d\d:\d\d עד /.test(l)), text);
  data.settings.reminders.discreetWords = { immersion: 'הערב שלנו' };
  assert.match(partnerMessage(data, run(data), { day: today, minutes: 0 }, onot), /הערב שלנו: /);
});

test('while no custom is chosen, the summary says so and shows no values', () => {
  const data = sample();
  Object.assign(data.settings, { minhagPending: true, manualMode: true });
  const text = summary(data, run(data), today, { range: all, notes: false, questions: false }, 'text');
  assert.match(text, /מנהג: עוד לא נבחר\n\n/);
});

test('each onah in the message ends when it really ends, also when two begin together', () => {
  // By this custom a whole day of onah beinonit and the night of the day of the month begin at the same sunset.
  const data = emptyData('he', structuredClone(minhagById('belz').settings));
  data.cycles = [{
    id: 'a', date: '2026-12-06', time: '01:30', location: DEFAULT_LOCATION, decisions: [], hefsek: { id: 'ha', date: '2026-12-17' },
  }];
  const result = run(data);
  const together = result.expected.filter((x) => result.expected.some((y) => y !== x && y.from.instant === x.from.instant && y.last !== x.last));
  assert.equal(together.length, 2);
  for (const discreet of [true, false]) {
    const text = partnerMessage(data, result, { day: today, minutes: 0 }, { hefsek: false, immersion: false, onot: true, discreet });
    if (discreet) {
      // One continuous time, from the first beginning to the last end.
      assert.equal(text, `שומרים מרחק: ${momentBrief(result.expected[0]!.from, 'he')} עד ${momentBrief(result.expected.reduce((a, b) => (b.last > a.last ? b : a)).to, 'he')}`);
      continue;
    }
    for (const x of result.expected) assert.ok(text.includes(`${momentBrief(x.from, 'he')} עד ${momentBrief(x.to, 'he')}`) || x.from.day === x.to.day, text);
    assert.equal(new Set(text.split('\n')).size, text.split('\n').length, text);
  }
});

test('an onah that ended earlier today is not sent any more', () => {
  const data = sample();
  const result = run(data);
  const only = { hefsek: false, immersion: false, onot: true, discreet: false };
  const o = result.expected.reduce((x, y) => (y.to.instant < x.to.instant ? y : x));
  const lines = (minutes: number): number => partnerMessage(data, result, { day: o.to.day, minutes }, only).split('\n').filter(Boolean).length;
  assert.ok(lines(o.to.minutes - 1) > lines(o.to.minutes));
});

test('what was chosen and has nothing to say is named', () => {
  const data = sample();
  const result = run(data);
  const all3 = { hefsek: true, immersion: true, onot: true, discreet: true };
  const late = { day: dayFromIso('2028-01-01'), minutes: 0 };
  assert.ok(nothingToSay(data, result, late, all3).includes('onot'));
  assert.deepEqual(nothingToSay(data, result, late, { ...all3, immersion: false, onot: false, hefsek: false }), []);
});

test('a question for a rabbi names its kind also when nothing was written', () => {
  const data = sample();
  data.observations = [{ id: 's', date: '2026-12-22', type: 'stain', text: '', answered: false }];
  const text = summary(data, run(data), today, { range: all, notes: false, questions: true }, 'text');
  assert.match(text, /22 בדצמבר 2026, כתם/);
});
