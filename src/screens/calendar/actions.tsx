/** Actions on records that several screens offer. Each one asks when needed and can be undone. */
import { checkHefsek, dayFromIso, isoFromDay } from '../../../engine/src/index.ts';
import type { HistoryProblem } from '../../core/history.ts';
import { newId, type StoredCycle } from '../../core/model.ts';
import { getStore } from '../../core/store.ts';
import { dateBy, isoText } from '../../i18n/dates.ts';
import { fill, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { todayHere } from '../../logic/calendar.ts';
import { Changes, expectedWith } from '../../ui/Changes.tsx';
import { confirmAction, toast } from '../../ui/kit.tsx';

/** A date in the calendar the user chose. */
export const shownDate = (day: number): string => dateBy(day, getStore().settings.calendar);

/** Tells that something was done, with a way back. */
export function doneToast(text: string): void {
  const store = getStore();
  const step = store.undoSteps[store.undoSteps.length - 1];
  toast(text, {
    label: texts(common).undo,
    // Undo takes back the last step, and by then it may be another one.
    stillFits: () => store.undoSteps[store.undoSteps.length - 1] === step,
    run: () => {
      store.undo();
      toast(texts(calendarStrings).undone);
    },
  });
}

export async function recordHefsek(day: number, earlyAllowed: boolean): Promise<boolean> {
  const store = getStore();
  const t = texts(calendarStrings);
  const checked = checkHefsek(store.result, day);
  // The customary day is not known before a custom is chosen.
  const check = checked === 'needsOverride' && store.settings.minhagPending ? 'ok' : checked;
  const next = store.result.next;
  if (next.action !== 'hefsek') return false;
  if (check === 'tooEarly' || (check === 'needsOverride' && !earlyAllowed)) {
    toast(fill(t.tooEarlyHefsek, { date: shownDate(earlyAllowed ? next.earliestWithOverride : next.earliestDay) }));
    return false;
  }
  if (day > todayHere(store.data)) {
    const yes = await confirmAction({ title: t.futureTitle, body: fill(t.futureHefsek, { date: shownDate(day) }), confirm: t.futureConfirm });
    if (!yes) return false;
  }
  const date = isoFromDay(day);
  store.record('addHefsek', (d) => {
    d.cycles[d.cycles.length - 1]!.hefsek = { id: newId(), date, ...(check === 'needsOverride' ? { early: true } : {}) };
  }, date);
  doneToast(t.hefsekSaved);
  return true;
}

export async function deleteSighting(cycle: StoredCycle): Promise<boolean> {
  const store = getStore();
  const t = texts(calendarStrings);
  const rest = store.data.cycles.filter((c) => c.id !== cycle.id);
  const yes = await confirmAction({
    title: fill(t.deleteSightingTitle, { date: isoText(cycle.date) }),
    body: (
      <>
        {(cycle.hefsek || cycle.decisions.length > 0) && <p>{t.deleteSightingBody}</p>}
        <Changes before={store.result.expected} after={expectedWith({ cycles: rest })} />
      </>
    ),
    confirm: texts(common).delete,
    danger: true,
  });
  if (!yes) return false;
  store.record('deleteSighting', (d) => { d.cycles = d.cycles.filter((c) => c.id !== cycle.id); }, cycle.date);
  doneToast(t.deleted);
  return true;
}

export async function deleteHefsek(cycle: StoredCycle): Promise<boolean> {
  const store = getStore();
  const t = texts(calendarStrings);
  const date = cycle.hefsek!.date;
  const without = store.data.cycles.map((c) => {
    if (c.id !== cycle.id) return c;
    const { hefsek: _gone, ...kept } = c;
    return kept;
  });
  const yes = await confirmAction({
    title: fill(t.deleteHefsekTitle, { date: isoText(date) }),
    body: <Changes before={store.result.expected} after={expectedWith({ cycles: without })} />,
    confirm: texts(common).delete,
    danger: true,
  });
  if (!yes) return false;
  store.record('deleteHefsek', (d) => { delete d.cycles.find((c) => c.id === cycle.id)!.hefsek; }, date);
  doneToast(t.deleted);
  return true;
}

export async function deleteCustomOnah(id: string): Promise<void> {
  const store = getStore();
  const t = texts(calendarStrings);
  const onah = store.data.customOnot.find((o) => o.id === id);
  if (!onah || !(await confirmAction({ title: fill(t.customDelete, { name: onah.name }), confirm: texts(common).delete, danger: true }))) return;
  store.record('deleteCustomOnah', (d) => { d.customOnot = d.customOnot.filter((o) => o.id !== id); }, onah.date);
  doneToast(t.deleted);
}

export function problemText(p: HistoryProblem, cycles: readonly StoredCycle[]): string {
  const t = texts(calendarStrings);
  const c = cycles.find((x) => x.id === p.cycleId)!;
  const at = cycles.indexOf(c);
  switch (p.type) {
    case 'sightingOrder': return t.problemOrder;
    case 'sightingBeforeHefsek': return fill(t.problemBeforeHefsek, { date: isoText(c.date) });
    case 'sightingTooEarly': return fill(t.problemEarlySighting, { date: isoText(c.date) });
    case 'hefsekBeforeSighting': return t.problemHefsekBefore;
    case 'hefsekEarly': return fill(t.problemHefsekEarly, { date: isoText(c.hefsek!.date) });
    case 'missingHefsek': return fill(t.problemMissing, { date: isoText((cycles[at] ?? c).date) });
    case 'noSunTimes': return t.problemSun;
    case 'invalidDate': return t.problemDate;
  }
}

export const cycleOnDay = (cycles: readonly StoredCycle[], day: number): StoredCycle | undefined =>
  cycles.find((c) => dayFromIso(c.date) === day);
