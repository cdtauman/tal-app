import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import {
  dayFromIso, formatMoment, instantFromLocal, localMoment, minhagById, minutesFromTime, type GeoLocation,
} from '../engine/src/index.ts';
import { computeHistory } from '../src/core/history.ts';
import { DEFAULT_LOCATION, emptyData, type AppData, type StoredCycle } from '../src/core/model.ts';
import { Store } from '../src/core/store.ts';
import { planReminders, type PlannedReminder } from '../src/logic/reminders.ts';
import { startReminders } from '../src/logic/reminderSync.ts';
import { MemoryPlatform } from './memoryPlatform.ts';

const BEIT_SHEMESH: GeoLocation = { name: 'בית שמש', lat: 31.75, lon: 34.987, tz: 'Asia/Jerusalem' };
const NEW_YORK: GeoLocation = { name: 'New York', lat: 40.713, lon: -74.006, tz: 'America/New_York' };

const at = (iso: string, time: string, tz = BEIT_SHEMESH.tz): number => instantFromLocal(dayFromIso(iso), minutesFromTime(time), tz);

const cycle = (date: string, time: string, hefsek?: string, location = BEIT_SHEMESH): StoredCycle => ({
  id: date, date, time, location, decisions: [], ...(hefsek ? { hefsek: { id: `h${date}`, date: hefsek } } : {}),
});

function dataWith(cycles: StoredCycle[], change?: (d: AppData) => void): AppData {
  const d = emptyData('en', structuredClone(minhagById('willig').settings));
  d.cycles = cycles;
  d.settings.location = BEIT_SHEMESH;
  d.settings.reminders.discreet = false;
  change?.(d);
  return d;
}

function plan(d: AppData, now: number): PlannedReminder[] {
  return planReminders(d, computeHistory(d.cycles, d.settings.rules, d.settings.manualMode).result, now);
}

const when = (list: readonly PlannedReminder[], tz = BEIT_SHEMESH.tz): string[] => list.map((r) => formatMoment(localMoment(r.at, tz)));

const EVERYTHING = (d: AppData): void => {
  Object.assign(d.settings.reminders, {
    hefsek: true, hefsekUntilRecorded: true, checks: true, checksAfternoon: true, immersion: true, onot: true, ovulation: true, health: true,
  });
};

test('nothing is planned while everything is off', () => {
  assert.deepEqual(plan(dataWith([cycle('2026-08-05', '10:00', '2026-08-11')]), at('2026-08-11', '12:00')), []);
});

test('hefsek: on the first possible day, two hours before sunset, and daily for a week when asked', () => {
  const now = at('2026-08-05', '12:00');
  const once = plan(dataWith([cycle('2026-08-05', '10:00')], (d) => { d.settings.reminders.hefsek = true; }), now);
  assert.equal(once.length, 1);
  assert.match(when(once)[0]!, /^2026-08-09 17:(29|30)$/); // day 5; sunset is at 19:30
  assert.match(once[0]!.body, /19:(29|30)/);
  const daily = plan(dataWith([cycle('2026-08-05', '10:00')], (d) => {
    Object.assign(d.settings.reminders, { hefsek: true, hefsekUntilRecorded: true });
  }), now);
  assert.deepEqual(when(daily).map((x) => x.slice(0, 10)), [9, 10, 11, 12, 13, 14, 15].map((n) => `2026-08-${String(n).padStart(2, '0')}`));
  const recorded = plan(dataWith([cycle('2026-08-05', '10:00', '2026-08-11')], (d) => {
    Object.assign(d.settings.reminders, { hefsek: true, hefsekUntilRecorded: true });
  }), now);
  assert.deepEqual(recorded, []);
});

test('a custom that allows day 4 moves the hefsek reminder', () => {
  const d = dataWith([cycle('2026-08-05', '10:00')], (x) => {
    x.settings.reminders.hefsek = true;
    x.settings.rules = structuredClone(minhagById('bukharian').settings);
  });
  assert.match(when(plan(d, at('2026-08-05', '12:00')))[0]!, /^2026-08-08/);
});

test('checks run on the seven days after the hefsek day, and skip what was marked', () => {
  const cycles = [cycle('2026-08-05', '10:00', '2026-08-11')];
  const now = at('2026-08-11', '20:00');
  const morning = plan(dataWith(cycles, (d) => { d.settings.reminders.checks = true; }), now);
  assert.deepEqual(when(morning), [12, 13, 14, 15, 16, 17, 18].map((n) => `2026-08-${n} 08:00`));
  assert.equal(morning[2]!.title, 'Check, clean day 3 of 7');
  const both = plan(dataWith(cycles, (d) => {
    Object.assign(d.settings.reminders, { checks: true, checksAfternoon: true });
    d.checks = [{ id: 'a', date: '2026-08-12', time: 'morning' }];
  }), now);
  assert.equal(both.length, 13);
  assert.match(when(both)[0]!, /^2026-08-12 17:2\d$/);
});

test('immersion on the evening the engine returns, also when it is put off', () => {
  const on = (d: AppData): void => { d.settings.reminders.immersion = true; };
  const usual = plan(dataWith([cycle('2026-08-05', '10:00', '2026-08-11')], on), at('2026-08-12', '10:00'));
  assert.deepEqual(when(usual), ['2026-08-18 20:00']);
  // Yom Kippur 5787 begins on the evening of 20 September 2026, seven days after this hefsek.
  const fast = plan(dataWith([cycle('2026-09-08', '10:00', '2026-09-13')], on), at('2026-09-14', '10:00'));
  assert.deepEqual(when(fast), ['2026-09-21 20:00']);
});

test('onot: at 11:00 on the day one begins at sunset, at 20:00 on the evening before one begins at sunrise', () => {
  const on = (d: AppData): void => { d.settings.reminders.onot = true; };
  // Day sighting on 5.8: day 30 is 3.9, and it begins at sunrise.
  const day = plan(dataWith([cycle('2026-08-05', '10:00', '2026-08-11')], on), at('2026-08-19', '10:00'));
  assert.ok(when(day).includes('2026-09-02 20:00'));
  assert.ok(day.every((r) => r.kind === 'onah'));
  // Night sighting on the evening of 5.8 belongs to 6.8: day 30 is the night that begins on the evening of 3.9.
  const night = plan(dataWith([cycle('2026-08-05', '22:00', '2026-08-11')], on), at('2026-08-19', '10:00'));
  const beinonit = night.find((r) => r.title.includes('Onah beinonit'))!;
  assert.equal(when([beinonit])[0], '2026-09-03 11:00');
  for (const r of [...day, ...night]) assert.match(r.body, /onah: \d+\/\d+\/2026, \d\d:\d\d until/);
});

test('Or Zarua onot are announced as well, and onot at the same time share one reminder', () => {
  const d = dataWith([cycle('2026-08-05', '10:00', '2026-08-11'), cycle('2026-09-03', '10:00', '2026-09-08')], (x) => {
    x.settings.reminders.onot = true;
    x.settings.rules = structuredClone(minhagById('satmar').settings);
  });
  const list = plan(d, at('2026-09-16', '10:00'));
  assert.ok(list.some((r) => r.title.includes('Or Zarua (')));
  const expected = computeHistory(d.cycles, d.settings.rules, false).result.expected;
  assert.equal(list.length, new Set(expected.map((o) => `${o.first}|${o.last}`)).size);
  assert.ok(list.some((r) => r.title.includes(', ')), 'day 30 and the 30-day interval fall together');
});

test('custom onot count as onot; manual mode has neither onot nor ovulation, and keeps the rest', () => {
  const cycles = [cycle('2026-08-05', '10:00', '2026-08-11'), cycle('2026-09-03', '10:00', '2026-09-08')];
  const now = at('2026-09-09', '06:00');
  const add = (d: AppData): void => {
    EVERYTHING(d);
    d.customOnot = [{ id: 'x', date: '2026-09-20', part: 'day', name: 'Mine' }, { id: 'y', date: '2026-09-22', part: 'night', name: '' }];
  };
  const auto = plan(dataWith(cycles, add), now);
  assert.deepEqual(when(auto.filter((r) => r.title === 'Mine')), ['2026-09-19 20:00']);
  assert.deepEqual(when(auto.filter((r) => r.title === 'Custom onah')), ['2026-09-21 11:00']);
  assert.ok(auto.some((r) => r.kind === 'ovulation'));
  const manual = plan(dataWith(cycles, (d) => {
    add(d);
    d.settings.manualMode = true;
  }), now);
  assert.deepEqual([...new Set(manual.map((r) => r.kind))].sort(), ['check', 'health', 'immersion']);
});

test('health reminder a week after the immersion night; preparation only on the chosen days', () => {
  const d = dataWith([cycle('2026-08-05', '10:00', '2026-08-11')], (x) => {
    x.settings.reminders.health = true;
    x.settings.reminders.preparation = { on: true, name: 'Call Dina', days: [2, 7], at: 'noon' };
  });
  const list = plan(d, at('2026-08-11', '21:00'));
  assert.deepEqual(when(list), ['2026-08-13 13:00', '2026-08-18 13:00', '2026-08-25 20:00']);
  assert.equal(list[0]!.title, 'Call Dina');
});

test('discreet wording hides every real term and the private name, and can be replaced', () => {
  const cycles = [cycle('2026-08-05', '10:00', '2026-08-11'), cycle('2026-09-03', '10:00')];
  const discreet = (d: AppData): void => {
    EVERYTHING(d);
    d.settings.reminders.discreet = true;
    d.settings.reminders.preparation = { on: true, name: 'Call Dina', days: [1], at: 'morning' };
    d.settings.reminders.discreetWords = { hefsek: 'Water the plants', check: ' ' };
  };
  const open = plan(dataWith(cycles, discreet), at('2026-09-03', '12:00'));
  const clean = plan(dataWith([cycle('2026-09-03', '10:00', '2026-09-08')], discreet), at('2026-09-08', '20:00'));
  const text = [...open, ...clean].map((r) => `${r.title} ${r.body}`).join('\n');
  assert.doesNotMatch(text, /hefsek|check|clean|immersion|onah|zarua|beinonit|interval|ovulation|niddah|dina|sunset/i);
  assert.ok(open.some((r) => r.title === 'Water the plants'));
  assert.ok(clean.some((r) => r.title === 'Daily task'), 'an empty replacement falls back to the default');
});

test('the language of reminders can differ from the interface', () => {
  const d = dataWith([cycle('2026-08-05', '10:00', '2026-08-11')], (x) => {
    x.settings.reminders.immersion = true;
    x.settings.reminders.language = 'he';
  });
  assert.equal(plan(d, at('2026-08-12', '10:00'))[0]!.title, 'ליל טבילה');
});

test('a time after the deadline is moved to an hour before it', () => {
  const d = dataWith([cycle('2026-08-05', '22:00', '2026-08-11')], (x) => {
    x.settings.reminders.onot = true;
    x.settings.reminders.times.onahFromSunset = { mode: 'clock', time: '23:00' };
  });
  for (const [i, r] of plan(d, at('2026-08-19', '10:00')).entries()) {
    const start = computeHistory(d.cycles, d.settings.rules, false).result.expected.map((o) => o.from.instant);
    assert.ok(start.includes(r.at + 3_600_000), `reminder ${i}`);
  }
});

test('onot follow the clock of the last sighting, daily reminders the clock of the place in the settings', () => {
  const d = dataWith([cycle('2026-08-05', '10:00', '2026-08-11', NEW_YORK)], (x) => {
    Object.assign(x.settings.reminders, { onot: true, immersion: true });
  });
  const list = plan(d, at('2026-08-12', '10:00'));
  assert.equal(when(list.filter((r) => r.kind === 'immersion'))[0], '2026-08-18 20:00');
  for (const r of list.filter((x) => x.kind === 'onah')) {
    assert.match(when([r], NEW_YORK.tz)[0]!, / (20|11):00$/);
    assert.match(r.body, /\(New York\)/);
  }
});

test('sorted, within 60 days, at most 60, with stable unique positive ids', () => {
  const d = dataWith([cycle('2026-08-05', '10:00', '2026-08-11')], (x) => {
    EVERYTHING(x);
    x.customOnot = Array.from({ length: 80 }, (_, i) => ({ id: `c${i}`, date: `2026-09-${String((i % 28) + 1).padStart(2, '0')}`, part: 'day' as const, name: `n${i}` }));
  });
  const now = at('2026-08-11', '21:00');
  const list = plan(d, now);
  assert.equal(list.length, 60);
  assert.deepEqual(list.map((r) => r.at), list.map((r) => r.at).sort((a, b) => a - b));
  assert.equal(new Set(list.map((r) => r.id)).size, 60);
  for (const r of list) {
    assert.ok(Number.isInteger(r.id) && r.id > 1 && r.id < 2 ** 31);
    assert.ok(r.at > now && r.at <= now + 60 * 86_400_000);
  }
  const later = new Map(plan(d, now + 86_400_000 * 2).map((r) => [`${r.at}|${r.title}`, r.id]));
  for (const r of list) assert.ok([r.id, undefined].includes(later.get(`${r.at}|${r.title}`)));
});

test('sync: once after quick changes, not cancelled by locking, and again on return', async () => {
  const platform = new MemoryPlatform();
  const store = new Store(platform, 'en');
  await store.start();
  await store.vault.setCode('1234');
  const stop = startReminders(store, 20);
  await wait(60);
  assert.equal(platform.scheduled.length, 1, 'planned at the start');

  const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  store.update((d) => {
    d.settings.location = DEFAULT_LOCATION;
    d.settings.reminders.onot = true;
  });
  store.record('addCustomOnah', (d) => void d.customOnot.push({ id: 'a', date: soon, part: 'day', name: '' }));
  await wait(60);
  assert.equal(platform.scheduled.length, 2, 'two quick changes, one new plan');
  assert.equal(platform.scheduled[1]!.length, 1);
  assert.deepEqual(Object.keys(platform.scheduled[1]![0]!).sort(), ['at', 'body', 'id', 'title']);

  store.record('addCustomOnah', (d) => void d.customOnot.push({ id: 'b', date: soon, part: 'night', name: '' }));
  store.lock();
  await wait(60);
  assert.equal(platform.scheduled.length, 3, 'the change made just before locking is carried out');
  assert.equal(platform.scheduled[2]!.length, 2);
  platform.comeToForeground();
  await wait(60);
  assert.equal(platform.scheduled.length, 3, 'nothing happens while locked');

  await store.unlock('1234');
  await wait(60);
  platform.comeToForeground();
  await wait(60);
  assert.equal(platform.scheduled.at(-1)!.length, 2);
  await store.eraseAll();
  await wait(60);
  assert.deepEqual(platform.scheduled.at(-1), []);
  stop();
});
