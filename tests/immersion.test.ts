/** What the app says about the night of immersion when a rabbi has to be asked first. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayFromIso, isoFromDay, minhagById, type GeoLocation } from '../engine/src/index.ts';
import { computeHistory, pastImmersions } from '../src/core/history.ts';
import { emptyData, type AppData, type CustomOnah, type Lang, type StoredCycle } from '../src/core/model.ts';
import { civilDateText } from '../src/i18n/dates.ts';
import { dayInfo, headline } from '../src/logic/calendar.ts';
import { calendarFile, nothingToSay, partnerMessage, type ShareChoice } from '../src/logic/exports.ts';
import { planReminders, type PlannedReminder } from '../src/logic/reminders.ts';

const PLACE: GeoLocation = { name: 'בית שמש', lat: 31.75, lon: 34.987, tz: 'Asia/Jerusalem' };
const LANGS: readonly Lang[] = ['he', 'en', 'fr', 'es', 'ru'];
const IMMERSION: ShareChoice = { immersion: true, hefsek: false, onot: false, discreet: false };
const ON = { hefsek: true, checks: true, checksAfternoon: true, immersion: true, onot: true, ovulation: true, health: true, discreet: false };

const cycle = (date: string, hefsek?: string, birth = false): StoredCycle => ({
  id: date, date, time: '10:00', location: PLACE, decisions: [],
  ...(birth ? { birth: true } : {}), ...(hefsek ? { hefsek: { id: `h${date}`, date: hefsek } } : {}),
});

function world(cycles: StoredCycle[], change?: (d: AppData) => void) {
  const data = emptyData('en', structuredClone(minhagById('willig').settings));
  data.cycles = cycles;
  data.settings.location = PLACE;
  Object.assign(data.settings.reminders, ON);
  change?.(data);
  const { rules, manualMode } = data.settings;
  const { result, error } = computeHistory(data.cycles, rules, manualMode);
  assert.equal(error, null);
  return { data, result, plan: (now: string) => planReminders(data, result, Date.parse(`${now}T09:00:00Z`)) };
}

const noon = (day: number) => ({ day, minutes: 720 });
const kinds = (plan: readonly PlannedReminder[]): string[] => [...new Set(plan.map((r) => r.kind))].sort();
const texts = (plan: readonly PlannedReminder[]): string => plan.map((r) => `${r.title} ${r.body}`).join('\n');
/** Not written yet in the version these checks were first run on. */
const notes = async (w: ReturnType<typeof world>, day: number, lang: Lang = 'en'): Promise<string[]> =>
  (await import('../src/logic/immersionNotes.ts')).immersionNotes(w.data, w.result, day, lang);

// --- After a birth or a miscarriage ----------------------------------------------------------------------------------

const BEFORE = cycle('2026-07-08', '2026-07-13');
const AFTER_BIRTH = cycle('2026-08-05', '2026-08-11', true);
/** The date that would be given without a birth. */
const EVENING = world([BEFORE, cycle('2026-08-05', '2026-08-11')]).result.immersion!.eveningDay;

test('after a birth or miscarriage there is no immersion date, in any custom and in manual mode', () => {
  assert.equal(isoFromDay(EVENING), '2026-08-18');
  for (const manualMode of [false, true]) {
    for (const id of ['willig', 'chabad1', 'ovadiaYosef'] as const) {
      const w = world([BEFORE, AFTER_BIRTH], (d) => { d.settings.rules = minhagById(id).settings; d.settings.manualMode = manualMode; });
      assert.equal(w.result.immersion, null, id);
      assert.equal(w.result.immersionNeedsRabbi, true);
    }
  }
  // The first sighting in the app may also be the one after a birth.
  assert.equal(world([{ ...AFTER_BIRTH }]).result.immersion, null);
});

test('after a birth or miscarriage: no reminder of the immersion, nor of what is counted from it', () => {
  const usual = world([BEFORE, cycle('2026-08-05', '2026-08-11')]).plan('2026-08-11');
  assert.ok(kinds(usual).includes('immersion') && kinds(usual).includes('health'));
  const plan = world([BEFORE, AFTER_BIRTH]).plan('2026-08-11');
  assert.deepEqual(kinds(plan).filter((k) => k === 'immersion' || k === 'health'), []);
  assert.ok(kinds(plan).includes('check'), 'the rest goes on');
});

test('after a birth or miscarriage the calendar does not write the immersion on any day, and the top says to ask', () => {
  const { data, result } = world([BEFORE, AFTER_BIRTH]);
  for (let day = EVENING - 10; day < EVENING + 10; day++) {
    assert.ok(!dayInfo(day, data, result).words.some((w) => w.startsWith('immersion')), isoFromDay(day));
    const h = headline(result, noon(day));
    assert.ok(!['immersion', 'immersionTonight', 'immersionPassed', 'nextSighting'].includes(h.type), `${isoFromDay(day)}: ${h.type}`);
    if (h.type === 'clean') assert.equal(h.evening, null);
  }
  assert.equal(headline(result, noon(EVENING - 7)).type, 'immersionAsk', 'the day of the hefsek');
  assert.equal(headline(result, noon(EVENING - 3)).type, 'clean');
});

test('after a birth or miscarriage the date is in no message and no file', () => {
  const { data, result } = world([BEFORE, AFTER_BIRTH]);
  const now = noon(EVENING - 3);
  assert.equal(partnerMessage(data, result, now, IMMERSION), '');
  assert.ok(!calendarFile(data, result, now, IMMERSION).includes('VEVENT'));
  assert.deepEqual(nothingToSay(data, result, now, IMMERSION), ['immersion']);
});

test('the past immersion after a birth has no date either, and the next ordinary one does', () => {
  const cycles = [BEFORE, AFTER_BIRTH, cycle('2026-09-03', '2026-09-08')];
  const { data, result } = world(cycles);
  const past = pastImmersions(cycles, data.settings.rules, false);
  assert.ok(past.has(BEFORE.id));
  assert.ok(!past.has(AFTER_BIRTH.id));
  assert.ok(result.immersion);
  assert.equal(result.immersionNeedsRabbi, false);
});

test('before a hefsek is recorded there is nothing to hold', () => {
  assert.equal(world([BEFORE, cycle('2026-08-05', undefined, true)]).result.immersionNeedsRabbi, false);
});

test('after a birth or miscarriage she is sent to a rabbi, in every language', async () => {
  const w = world([BEFORE, AFTER_BIRTH]);
  const seen = new Set<string>();
  for (const lang of LANGS) {
    const said = await notes(w, EVENING - 3, lang);
    assert.equal(said.length, 1, lang);
    assert.ok(!said[0]!.includes(civilDateText(EVENING, lang)), lang);
    seen.add(said[0]!);
  }
  assert.equal(seen.size, LANGS.length);
  assert.deepEqual(await notes(world([BEFORE]), EVENING), [], 'nothing is said without a reason');
});

// --- A separation she added herself on the night of the immersion -------------------------------------------------------

const custom = (day: number, part: CustomOnah['part'] = 'night', name = 'Rabbi’s answer'): CustomOnah => ({ id: `o${day}${part}`, date: isoFromDay(day), part, name });
/** A night onah is kept by the date of the day after it. */
const SAME_NIGHT = custom(EVENING + 1);
const withCustom = (onah: CustomOnah, change?: (d: AppData) => void) =>
  world([BEFORE, cycle('2026-08-05', '2026-08-11')], (d) => { d.customOnot = [onah]; change?.(d); });

test('a separation that was added on the night of the immersion gives a warning in every language, and the date does not move', async () => {
  for (const manualMode of [false, true]) {
    const w = withCustom(SAME_NIGHT, (d) => { d.settings.manualMode = manualMode; });
    assert.equal(w.result.immersion!.eveningDay, EVENING, 'whether to put it off is for a rabbi');
    for (const lang of LANGS) {
      const said = await notes(w, EVENING - 3, lang);
      assert.equal(said.length, 1);
      assert.ok(said[0]!.includes(SAME_NIGHT.name) && said[0]!.includes(civilDateText(EVENING, lang)), said[0]);
    }
    assert.equal((await notes(w, EVENING)).length, 1, 'on the day itself');
    assert.deepEqual(await notes(w, EVENING + 1), [], 'and not after it');
  }
});

test('a separation at another time gives no warning', async () => {
  for (const onah of [custom(EVENING), custom(EVENING + 2), custom(EVENING, 'day'), custom(EVENING + 1, 'day')]) {
    assert.deepEqual(await notes(withCustom(onah), EVENING - 3), [], `${onah.date} ${onah.part}`);
  }
});

test('the reminder of the immersion says that there is a separation on that night; discreetly, it only sends her to the app', () => {
  const body = (w: ReturnType<typeof world>): string => w.plan('2026-08-12').find((r) => r.kind === 'immersion')!.body;
  const usual = body(withCustom(custom(EVENING + 2)));
  const warned = body(withCustom(SAME_NIGHT));
  assert.notEqual(warned, usual);
  assert.match(warned, /rabbi/i);
  const discreet = (d: AppData): void => { d.settings.reminders.discreet = true; };
  const quiet = body(withCustom(SAME_NIGHT, discreet));
  assert.notEqual(quiet, body(withCustom(custom(EVENING + 2), discreet)));
  assert.doesNotMatch(quiet, /rabbi|separation|immersion|onah/i);
});

test('in manual mode a separation that was added has a reminder, and nothing calculated has one', () => {
  const manual = (d: AppData): void => { d.settings.manualMode = true; };
  const plan = withCustom(custom(EVENING + 5), manual).plan('2026-08-12').filter((r) => r.kind === 'onah' || r.kind === 'ovulation');
  assert.equal(plan.length, 1);
  assert.match(texts(plan), /Rabbi’s answer/);
  const off = withCustom(custom(EVENING + 5), (d) => { manual(d); d.settings.reminders.onot = false; });
  assert.ok(!kinds(off.plan('2026-08-12')).includes('onah'), 'only when it is turned on');
  // Before the first sighting, and before a custom is chosen, she may already have an answer from a rabbi.
  const alone = world([], (d) => { d.customOnot = [custom(dayFromIso('2026-08-20'))]; d.settings.manualMode = true; d.settings.minhagPending = true; });
  assert.deepEqual(kinds(alone.plan('2026-08-12')), ['onah']);
});
