/** Recording a sighting, or changing one that was recorded. */
import { useState } from 'preact/hooks';
import {
  dayFromIso, isoFromDay, minutesFromTime, NoSunTimesError, onahDay, onahOfTime, onahPart, sunrise, sunset,
  checkSighting, type GeoLocation,
} from '../../../engine/src/index.ts';
import { BLOCKING, computeHistory, recordProblems, sortCycles } from '../../core/history.ts';
import { newId, type PartOfDay, type StoredCycle } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { hebrewOfDay, isoText, timeText } from '../../i18n/dates.ts';
import { fill, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { isFuture, startOfPart } from '../../logic/calendar.ts';
import { partName } from '../../logic/explain.ts';
import { Changes, expectedWith } from '../../ui/Changes.tsx';
import { Button, Checkbox, Choice, confirmAction, Field, More, Notice, Page, revealError, Row, TextArea, useChanged } from '../../ui/kit.tsx';
import { LocationPicker } from '../settings/LocationPicker.tsx';
import { deleteSighting, doneToast, problemText, shownDate } from './actions.tsx';
import type { Opened } from './CalendarScreen.tsx';
import { HefsekEditor } from './HefsekEditor.tsx';
import { TooEarlyChoices } from './TooEarly.tsx';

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
        part: partName(onahPart(onah)), date: hebrewOfDay(halachic),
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

/** Runs a calculation that needs sunrise or sunset, and gives null where there is none. */
function withSun<T>(run: () => T): T | null {
  try {
    return run();
  } catch (e) {
    if (e instanceof NoSunTimesError) return null;
    throw e;
  }
}

export function SightingForm({ cycle, day, open, onClose, onSaved }: {
  /** The record to change; without it a new one is made. */
  cycle?: StoredCycle;
  day: number;
  /** Opens something else in place of the form. Only the calendar, where new sightings are recorded, has it. */
  open?: (o: Opened) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const store = useStore();
  const t = texts(calendarStrings);
  const c = texts(common);
  const { cycles, settings } = store.data;
  const [date, setDate] = useState(cycle?.date ?? isoFromDay(day));
  const [clock, setClock] = useState(cycle && !cycle.partOnly ? cycle.time : '');
  const [unknown, setUnknown] = useState(cycle?.partOnly !== undefined);
  const [part, setPart] = useState<PartOfDay | null>(cycle?.partOnly ?? null);
  const [location, setLocation] = useState<GeoLocation>(cycle?.location ?? settings.location);
  const [birth, setBirth] = useState(cycle?.birth ?? false);
  const [note, setNote] = useState(cycle?.note ?? '');
  const [hefsek, setHefsek] = useState('');
  const [picking, setPicking] = useState(false);
  const [editingHefsek, setEditingHefsek] = useState(false);
  const [error, setError] = useState<{ at: 'date' | 'time' | 'form'; text: string } | null>(null);
  const time = !unknown ? clock : date && part ? withSun(() => startOfPart(part, dayFromIso(date), location)) ?? '' : '';
  const found = date && time ? placement(date, time, location) : null;
  // The hour that stands for a part of the day is not a real one, so it is never "close" to anything.
  const where = found && { ...found, near: found.near && !unknown };
  const isFirst = cycle ? cycles[0]?.id === cycle.id : !cycles.some((x) => x.date < date);
  const changed = useChanged(date, clock, unknown, part, location, birth, note, hefsek);

  const last = cycles[cycles.length - 1];
  /** An earlier sighting, that was not recorded in its time. Its hefsek is asked for here, and what changes is shown first. */
  const earlier = !cycle && last !== undefined && date !== '' && date < last.date;
  const { next } = store.result;
  const after = !cycle && !earlier && next.action === 'sighting' ? next.afterSunsetOf : null;
  const tooEarly = after !== null && date !== '' && (dayFromIso(date) < after
    || (time !== '' && withSun(() => checkSighting(store.result, date, time, location)) === 'tooEarly'));
  /** A mistake that was pointed out is gone as soon as something is changed. */
  const change = <T,>(set: (v: T) => void) => (v: T): void => {
    set(v);
    setError(null);
  };

  const save = async (e: Event): Promise<void> => {
    e.preventDefault();
    setError(null);
    const refuse = (at: 'date' | 'time' | 'form', text: string): void => {
      setError({ at, text });
      revealError();
    };
    if (!date) return refuse('date', t.dateRequired);
    if (unknown && !part) return refuse('time', t.partRequired);
    if (!time) return refuse('time', unknown ? t.problemSun : t.timeRequired);
    if (tooEarly) return revealError();

    const { birth: _b, note: _n, partOnly: _p, ...old } = cycle ?? { id: newId(), decisions: [] };
    const entry: StoredCycle = {
      ...old, date, time, ...(unknown && part ? { partOnly: part } : {}), location, ...(birth && !isFirst ? { birth: true } : {}), ...(note.trim() ? { note: note.trim() } : {}),
      ...(earlier && hefsek ? { hefsek: { id: newId(), date: hefsek } } : {}),
    };
    let list = sortCycles(cycle ? cycles.map((x) => (x.id === cycle.id ? entry : x)) : [...cycles, entry]);
    const known = new Set(recordProblems(cycles, settings).map((p) => `${p.type}|${p.cycleId}`));
    const problems = recordProblems(list, settings);
    const moved = cycle && list.findIndex((x) => x.id === cycle.id) !== cycles.findIndex((x) => x.id === cycle.id);
    const blocking = moved ? t.problemOrder : problems.filter((p) => BLOCKING.includes(p.type)).map((p) => problemText(p, list))[0];
    if (blocking) return refuse('form', blocking);
    if (!store.calculation.error && computeHistory(list, settings.rules, settings.manualMode).error?.type === 'order') return refuse('form', t.problemOrder);
    // An early hefsek is named in the question below, and saving it is the answer.
    if (earlier && problems.some((p) => p.type === 'hefsekEarly' && p.cycleId === entry.id)) {
      list = list.map((x) => (x.id === entry.id ? { ...x, hefsek: { ...x.hefsek!, early: true } } : x));
    }

    if (isFuture(date, time, location.tz)) {
      if (!(await confirmAction({ title: t.futureTitle, body: <p>{t.futureBody}</p>, confirm: t.futureConfirm }))) return;
    }
    if (cycle || earlier) {
      const fresh = problems.filter((p) => !known.has(`${p.type}|${p.cycleId}`));
      const ok = await confirmAction({
        title: t.changesTitle,
        body: (
          <>
            {fresh.map((p) => <Notice key={p.type + p.cycleId} tone="warning">{problemText(p, list)}</Notice>)}
            <Changes before={store.result.expected} after={expectedWith({ cycles: list })} />
          </>
        ),
        confirm: cycle ? t.saveChanges : c.save,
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
    doneToast(cycle ? t.sightingUpdated : t.sightingSaved);
    onSaved();
  };

  return (
    <Page title={cycle ? t.editSighting : earlier ? t.addEarlier : t.newSighting} onBack={onClose} unsaved={changed && c.unsavedText}>
      <form class="form" onSubmit={(e) => void save(e)}>
        <Field
          label={c.date} type="date" value={date} max="2199-12-31" onInput={(e) => change(setDate)(e.currentTarget.value)}
          {...(date ? { hint: `${isoText(date)}, ${hebrewOfDay(dayFromIso(date))}` } : {})}
          {...(error?.at === 'date' ? { error: error.text } : {})}
        />
        {tooEarly && (
          <Notice tone="warning" alert>
            <p>{fill(t.tooEarlySighting, { date: shownDate(after!) })}</p>
            {open && last?.hefsek && <TooEarlyChoices cycle={last} day={dayFromIso(date)} open={open} record />}
          </Notice>
        )}
        <div class="when">
          {!unknown && (
            <Field
              label={c.time} type="time" value={clock} hint={t.timeHint} onInput={(e) => change(setClock)(e.currentTarget.value)}
              {...(cycle ? {} : { 'data-autofocus': true })} {...(error?.at === 'time' ? { error: error.text } : {})}
            />
          )}
          <Checkbox label={t.timeUnknown} checked={unknown} onChange={change(setUnknown)} />
          {unknown && (
            <>
              <Choice<PartOfDay>
                label={t.whenAbout} value={part} onChange={change(setPart)}
                options={[
                  { value: 'beforeSunrise', label: t.partBeforeSunrise }, { value: 'day', label: t.partDay }, { value: 'afterSunset', label: t.partAfterSunset },
                ]}
              />
              {error?.at === 'time' && <p class="error" role="alert">{error.text}</p>}
              <p class="hint">{t.unknownHint}</p>
            </>
          )}
        </div>
        <div class="rows"><Row icon="pin" title={location.name} value={t.changePlace} onClick={() => setPicking(true)} /></div>
        {date && <SunLine date={date} location={location} />}
        {where && <Notice tone={where.near ? 'warning' : 'info'}><p>{where.text}</p>{where.near && <p>{t.nearBoundary}</p>}</Notice>}
        {earlier && (
          <Field
            label={t.earlierHefsek} type="date" value={hefsek} min={date} max={last.date} onInput={(e) => change(setHefsek)(e.currentTarget.value)}
            hint={hefsek ? `${isoText(hefsek)}, ${hebrewOfDay(dayFromIso(hefsek))}` : t.earlierHefsekHint}
          />
        )}
        {!isFirst && <More title={t.specialCase} open={cycle?.birth === true}><Checkbox label={t.birthLabel} checked={birth} onChange={setBirth} /></More>}
        <TextArea label={t.noteLabel} hint={c.optional} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        {error?.at === 'form' && <p class="error" role="alert">{error.text}</p>}
        <div class="button-row">
          <Button kind="primary" type="submit">{c.save}</Button>
          <Button onClick={onClose}>{c.cancel}</Button>
        </div>
      </form>
      {cycle && (
        <div class="button-row">
          {(cycle.hefsek || cycle.id !== last?.id) && (
            <Button icon={cycle.hefsek ? 'pencil' : 'plus'} onClick={() => setEditingHefsek(true)}>{cycle.hefsek ? t.editHefsek : t.addHefsek}</Button>
          )}
          <Button icon="trash" onClick={() => void deleteSighting(cycle).then((gone) => gone && onSaved())}>{t.undoDeleteSighting}</Button>
        </div>
      )}
      {cycle && editingHefsek && <HefsekEditor cycle={cycle} onClose={() => setEditingHefsek(false)} />}
      {picking && (
        <LocationPicker
          value={location} recent={settings.recentLocations} onClose={() => setPicking(false)}
          onPick={(l) => { change(setLocation)(l); setPicking(false); }}
        />
      )}
    </Page>
  );
}
