/** Recording a sighting, or changing one that was recorded. */
import { useState } from 'preact/hooks';
import {
  dayFromIso, isoFromDay, minutesFromTime, NoSunTimesError, onahDay, onahOfTime, onahPart, sunrise, sunset,
  checkSighting, type GeoLocation,
} from '../../../engine/src/index.ts';
import { BLOCKING, historyProblems, sortCycles } from '../../core/history.ts';
import { newId, type StoredCycle } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { civilDateText, hebrewOfDay, isoText, timeText } from '../../i18n/dates.ts';
import { fill, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { isFuture } from '../../logic/calendar.ts';
import { partName } from '../../logic/explain.ts';
import { Changes, expectedWith } from '../../ui/Changes.tsx';
import { Button, Checkbox, confirmAction, Field, Notice, Page, revealError, Row, TextArea } from '../../ui/kit.tsx';
import { LocationPicker } from '../settings/LocationPicker.tsx';
import { doneToast, problemText, shownDate } from './actions.tsx';

/** Minutes from sunrise or sunset within which the form suggests asking. It changes no calculation. */
const NEAR_BOUNDARY_MINUTES = 5;
const RECENT_PLACES = 6;

const samePlace = (a: GeoLocation, b: GeoLocation): boolean => a.lat === b.lat && a.lon === b.lon && a.tz === b.tz;

interface Placement {
  text: string;
  near: boolean;
}

/** Which onah a moment belongs to, or null when it cannot be told. */
function placement(date: string, time: string, location: GeoLocation): Placement | null {
  try {
    const day = dayFromIso(date);
    const onah = onahOfTime(day, time, location);
    const minutes = minutesFromTime(time);
    const edges = [sunrise(day, location).minutes, sunset(day, location).minutes];
    const halachic = onahDay(onah);
    return {
      text: fill(texts(calendarStrings).belongs, {
        part: partName(onahPart(onah)), date: `${hebrewOfDay(halachic)} (${civilDateText(halachic)})`,
      }),
      near: edges.some((e) => Math.abs(e - minutes) <= NEAR_BOUNDARY_MINUTES),
    };
  } catch {
    return null;
  }
}

export function SunLine({ date, location }: { date: string; location: GeoLocation }) {
  const t = texts(calendarStrings);
  try {
    const day = dayFromIso(date);
    return (
      <p class="hint">
        {fill(t.sunTimes, { rise: timeText(sunrise(day, location)), set: timeText(sunset(day, location)), place: location.name })}
      </p>
    );
  } catch (e) {
    return e instanceof NoSunTimesError ? <p class="error">{t.problemSun}</p> : null;
  }
}

export function SightingForm({ cycle, day, onClose, onSaved }: {
  /** The record to change; without it a new one is made. */
  cycle?: StoredCycle;
  day: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const store = useStore();
  const t = texts(calendarStrings);
  const c = texts(common);
  const { cycles, settings } = store.data;
  const [date, setDate] = useState(cycle?.date ?? isoFromDay(day));
  const [time, setTime] = useState(cycle?.time ?? '');
  const [location, setLocation] = useState<GeoLocation>(cycle?.location ?? settings.location);
  const [birth, setBirth] = useState(cycle?.birth ?? false);
  const [note, setNote] = useState(cycle?.note ?? '');
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<{ at: 'date' | 'time' | 'form'; text: string } | null>(null);
  const where = date && time ? placement(date, time, location) : null;
  const isFirst = cycle ? cycles[0]?.id === cycle.id : cycles.length === 0;

  const save = async (e: Event): Promise<void> => {
    e.preventDefault();
    setError(null);
    const refuse = (at: 'date' | 'time' | 'form', text: string): void => {
      setError({ at, text });
      revealError();
    };
    if (!date) return refuse('date', t.dateRequired);
    if (!time) return refuse('time', t.timeRequired);

    const { birth: _b, note: _n, ...old } = cycle ?? { id: newId(), decisions: [] };
    const entry: StoredCycle = {
      ...old, date, time, location, ...(birth && !isFirst ? { birth: true } : {}), ...(note.trim() ? { note: note.trim() } : {}),
    };
    const list = sortCycles(cycle ? cycles.map((x) => (x.id === cycle.id ? entry : x)) : [...cycles, entry]);
    const known = new Set(historyProblems(cycles, settings.rules).map((p) => `${p.type}|${p.cycleId}`));
    const problems = historyProblems(list, settings.rules);
    const moved = cycle && list.findIndex((x) => x.id === cycle.id) !== cycles.findIndex((x) => x.id === cycle.id);
    const blocking = moved ? t.problemOrder : problems.filter((p) => BLOCKING.includes(p.type)).map((p) => problemText(p, list))[0];
    if (blocking) return refuse('form', blocking);

    if (!cycle) {
      const next = store.result.next;
      if (next.action === 'sighting' && next.afterSunsetOf !== null && checkSighting(store.result, date, time, location) !== 'ok') {
        return refuse('form', fill(t.tooEarlySighting, { date: shownDate(next.afterSunsetOf) }));
      }
    }
    if (isFuture(date, time, location.tz)) {
      if (!(await confirmAction({ title: t.futureTitle, body: <p>{t.futureBody}</p>, confirm: t.futureConfirm }))) return;
    }
    if (cycle) {
      const fresh = problems.filter((p) => !known.has(`${p.type}|${p.cycleId}`));
      const ok = await confirmAction({
        title: t.changesTitle,
        body: (
          <>
            {fresh.map((p) => <Notice key={p.type + p.cycleId} tone="warning">{problemText(p, list)}</Notice>)}
            <Changes before={store.result.expected} after={expectedWith({ cycles: list })} />
          </>
        ),
        confirm: t.saveChanges,
      });
      if (!ok) return;
    }
    store.record(cycle ? 'editSighting' : 'addSighting', (d) => { d.cycles = list.map((x) => structuredClone(x)); }, date);
    const latest = list[list.length - 1]!.id === entry.id;
    if (latest && !samePlace(location, settings.location)) {
      const recent = [location, settings.location, ...settings.recentLocations];
      store.updateSettings({
        location,
        recentLocations: recent.filter((l, i) => recent.findIndex((x) => samePlace(x, l)) === i).slice(0, RECENT_PLACES),
      });
    }
    doneToast(t.sightingSaved);
    onSaved();
  };

  return (
    <Page title={cycle ? t.editSighting : t.newSighting} onBack={onClose}>
      <form class="form" onSubmit={(e) => void save(e)}>
        <Field
          label={c.date} type="date" value={date} max="2199-12-31" onInput={(e) => setDate(e.currentTarget.value)}
          {...(date ? { hint: `${isoText(date)}, ${hebrewOfDay(dayFromIso(date))}` } : {})}
          {...(error?.at === 'date' ? { error: error.text } : {})}
        />
        <Field
          label={c.time} type="time" value={time} hint={t.timeHint} onInput={(e) => setTime(e.currentTarget.value)}
          {...(cycle ? {} : { 'data-autofocus': true })} {...(error?.at === 'time' ? { error: error.text } : {})}
        />
        <div class="rows"><Row icon="pin" title={location.name} value={t.changePlace} onClick={() => setPicking(true)} /></div>
        {date && <SunLine date={date} location={location} />}
        {where && <Notice tone={where.near ? 'warning' : 'info'}><p>{where.text}</p>{where.near && <p>{t.nearBoundary}</p>}</Notice>}
        {!isFirst && <div class="rows"><Checkbox label={t.birthLabel} checked={birth} onChange={setBirth} /></div>}
        <TextArea label={t.noteLabel} hint={c.optional} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        {error?.at === 'form' && <p class="error" role="alert">{error.text}</p>}
        <div class="button-row">
          <Button kind="primary" type="submit">{c.save}</Button>
          <Button onClick={onClose}>{c.cancel}</Button>
        </div>
      </form>
      {picking && (
        <LocationPicker
          value={location} recent={settings.recentLocations} onClose={() => setPicking(false)}
          onPick={(l) => { setLocation(l); setPicking(false); }}
        />
      )}
    </Page>
  );
}
