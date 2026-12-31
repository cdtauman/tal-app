import { useState } from 'preact/hooks';
import { dayFromIso, isoFromDay } from '../../../engine/src/index.ts';
import { BLOCKING, recordProblems } from '../../core/history.ts';
import { newId, type StoredCycle } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { hebrewOfDay, isoText } from '../../i18n/dates.ts';
import { fill, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { Changes, expectedWith } from '../../ui/Changes.tsx';
import { Button, confirmAction, Field, revealError, Sheet, useChanged } from '../../ui/kit.tsx';
import { doneToast, problemText, shownDate } from './actions.tsx';

/** Changes the hefsek after a sighting, or adds the one that is missing there. */
export function HefsekEditor({ cycle, onClose }: { cycle: StoredCycle; onClose: () => void }) {
  const store = useStore();
  const t = texts(calendarStrings);
  const c = texts(common);
  const { cycles, settings } = store.data;
  const [date, setDate] = useState(cycle.hefsek?.date ?? '');
  const [error, setError] = useState('');
  const changed = useChanged(date);
  const refuse = (text: string): void => {
    setError(text);
    revealError();
  };

  const save = async (): Promise<void> => {
    if (!date) return refuse(t.dateRequired);
    const { early: _e, ...hefsek } = cycle.hefsek ?? { id: newId() };
    const with_ = (early: boolean): StoredCycle[] =>
      cycles.map((x) => (x.id === cycle.id ? { ...x, hefsek: { ...hefsek, date, ...(early ? { early: true } : {}) } } : x));
    let list = with_(false);
    const problems = recordProblems(list, settings);
    const mine = problems.filter((p) => p.cycleId === cycle.id);
    const blocking = mine.find((p) => BLOCKING.includes(p.type));
    if (blocking) return refuse(problemText(blocking, list));
    const following = cycles[cycles.findIndex((x) => x.id === cycle.id) + 1];
    if (following && problems.some((p) => p.cycleId === following.id && p.type === 'sightingBeforeHefsek')) {
      return refuse(problemText({ type: 'sightingBeforeHefsek', cycleId: following.id }, list));
    }
    if (mine.some((p) => p.type === 'hefsekEarly')) {
      const from = store.result.cycles.find((x) => x.sighting.id === cycle.id)!.day + settings.rules.earliestHefsekDay - 1;
      if (!(await confirmAction({ title: t.earlyTitle, body: <p>{fill(t.earlyBody, { date: shownDate(from) })}</p>, confirm: t.earlyConfirm }))) return;
      list = with_(true);
    }
    const ok = await confirmAction({
      title: t.changesTitle, body: <Changes before={store.result.expected} after={expectedWith({ cycles: list })} />, confirm: t.saveChanges,
    });
    if (!ok) return;
    store.record(cycle.hefsek ? 'editHefsek' : 'addHefsek', (d) => { d.cycles = structuredClone(list); }, date);
    doneToast(cycle.hefsek ? t.hefsekUpdated : t.hefsekSaved);
    onClose();
  };

  return (
    <Sheet title={cycle.hefsek ? t.editHefsek : t.addHefsek} onClose={onClose} unsaved={changed && c.unsavedText} footer={<><Button kind="primary" onClick={() => void save()}>{c.save}</Button><Button onClick={onClose}>{c.cancel}</Button></>}>
      <Field
        label={c.date} type="date" value={date} min={cycle.date} max={isoFromDay(dayFromIso(cycle.date) + 400)}
        onInput={(e) => { setDate(e.currentTarget.value); setError(''); }}
        {...(date ? { hint: `${isoText(date)}, ${hebrewOfDay(dayFromIso(date))}` } : {})} {...(error ? { error } : {})}
      />
    </Sheet>
  );
}
