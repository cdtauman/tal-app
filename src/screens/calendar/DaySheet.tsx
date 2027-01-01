/** Everything about one day, and everything that can be recorded on it. */
import { useState } from 'preact/hooks';
import { checkHefsek, dayFromIso, isoFromDay, onahDay, onahOfTime, onahPart } from '../../../engine/src/index.ts';
import { newId, type CheckMark, type StoredCycle } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { civilDateText, hebrewOfDay, weekdayText } from '../../i18n/dates.ts';
import { fill, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { activeLocation, bandsOnDay, cleanDayNumber, customOnahTimes, dayInfo, todayHere, type Band } from '../../logic/calendar.ts';
import { cycleTime, partName } from '../../logic/explain.ts';
import { sameNightTexts } from '../../logic/immersionNotes.ts';
import { CustomOnahCard, SeparationCard } from '../../ui/OnahCard.tsx';
import { Button, Checkbox, IconButton, More, Notice, Row, Sheet } from '../../ui/kit.tsx';
import { observationName } from '../vestot/ObservationEditor.tsx';
import { deleteCustomOnah, deleteHefsek, deleteSighting, recordHefsek, shownDate } from './actions.tsx';
import type { Opened } from './CalendarScreen.tsx';
import { holidayText, wordText } from './MonthGrid.tsx';
import { SunLine } from './SightingForm.tsx';
import { TooEarlyChoices } from './TooEarly.tsx';

function SightingRecord({ cycle, open }: { cycle: StoredCycle; open: (o: Opened) => void }) {
  const t = texts(calendarStrings);
  const c = texts(common);
  const onah = onahOfTime(dayFromIso(cycle.date), cycle.time, cycle.location);
  const day = onahDay(onah);
  return (
    <article class="record">
      <div class="row-text">
        <strong>{c.sighting}</strong>
        <span>{cycle.partOnly ? `${cycleTime(cycle)}, ${cycle.location.name}` : fill(t.startedAt, { time: cycle.time, place: cycle.location.name })}</span>
        <span class="row-value">{fill(t.onahIs, { part: partName(onahPart(onah)), date: hebrewOfDay(day) })}</span>
        {cycle.birth && <span class="row-value">{c.birth}</span>}
        {cycle.note && <p class="record-note">{cycle.note}</p>}
      </div>
      <IconButton icon="pencil" label={t.editSighting} onClick={() => open({ type: 'editSighting', id: cycle.id })} />
      <IconButton icon="trash" label={`${c.delete}: ${c.sighting}`} onClick={() => void deleteSighting(cycle)} />
    </article>
  );
}

function Checks({ day }: { day: number }) {
  const store = useStore();
  const t = texts(calendarStrings);
  const date = isoFromDay(day);
  const future = day > todayHere(store.data);
  const set = (time: CheckMark['time'], on: boolean): void =>
    store.record('markCheck', (d) => {
      d.checks = d.checks.filter((x) => x.date !== date || x.time !== time);
      if (on) d.checks.push({ id: newId(), date, time });
    }, date);
  return (
    <div class="rows">
      {(['morning', 'afternoon'] as const).map((time) => (
        <Checkbox
          key={time} label={time === 'morning' ? t.checkMorning : t.checkAfternoon} disabled={future}
          checked={store.data.checks.some((x) => x.date === date && x.time === time)} onChange={(on) => set(time, on)}
        />
      ))}
    </div>
  );
}

export function DaySheet({ day, bands, early, onEarly, open, onClose }: {
  day: number; bands: readonly Band[];
  /** A hefsek before the customary day was confirmed on this visit. */
  early: boolean;
  /** Asks for that confirmation. */
  onEarly: () => void;
  open: (o: Opened) => void;
  onClose: () => void;
}) {
  const store = useStore();
  const { data, result } = store;
  const t = texts(calendarStrings);
  const c = texts(common);
  const date = isoFromDay(day);
  const info = dayInfo(day, data, result, store.pastImmersions);
  const clean = cleanDayNumber(day, result);
  const sightings = data.cycles.filter((x) => x.date === date);
  const withHefsek = data.cycles.find((x) => x.hefsek?.date === date);
  const onot = bandsOnDay(bands, day);
  const notes = data.notes.filter((n) => n.date === date);
  const observations = data.observations.filter((o) => o.date === date);
  const { next } = result;
  const facts = [...info.words.filter((w) => w !== 'sighting' && w !== 'hefsek' && w !== 'hefsekPossible').map(wordText),
    ...info.holidays.map((h) => holidayText(h, data.settings.holidays === 'both'))];

  const future = day > todayHere(data);
  const last = data.cycles[data.cycles.length - 1];
  const [adding, setAdding] = useState(false);

  // One thing to record at most, and nothing on a day that has not come.
  let main: preact.ComponentChildren = null;
  if (store.calculation.error) main = null;
  else if (last && date < last.date) {
    // Before the latest sighting only an earlier one can be missing, and not between a sighting and its hefsek.
    const before = data.cycles.filter((x) => x.date <= date).pop();
    const within = before && (before.date === date || (before.hefsek !== undefined && date <= before.hefsek.date));
    main = !within && <Button icon="plus" onClick={() => open({ type: 'newSighting', day })}>{t.addEarlier}</Button>;
  } else if (future) {
    main = next.action === 'hefsek' && day === next.earliestDay && !data.settings.minhagPending
      && <p class="hint">{fill(t.tooEarlyHefsek, { date: shownDate(day) })}</p>;
  } else if (next.action === 'hefsek') {
    const checked = checkHefsek(result, day);
    const check = checked === 'needsOverride' && data.settings.minhagPending ? 'ok' : checked;
    main = check === 'ok' || (check === 'needsOverride' && early)
      ? (
        <Button kind="primary" icon="plus" onClick={() => void recordHefsek(day, early).then((ok) => ok && onClose())}>
          {check === 'ok' ? t.recordHefsek : t.recordEarlyHefsek}
        </Button>
      )
      : (
        <div>
          <p class="hint">{fill(t.tooEarlyHefsek, { date: shownDate(early || data.settings.minhagPending ? next.earliestWithOverride : next.earliestDay) })}</p>
          {check === 'needsOverride' && <button type="button" class="link" onClick={onEarly}>{t.earlyLink}</button>}
        </div>
      );
  } else {
    const after = next.afterSunsetOf;
    // Said here, before a form is filled in for nothing, together with what can be done instead.
    const why = after !== null && <p class="hint">{fill(t.tooEarlySighting, { date: shownDate(after) })}</p>;
    if (after === null || day >= after) {
      main = (
        <>
          <Button kind={clean === null && day !== after ? 'primary' : 'quiet'} icon="plus" onClick={() => open({ type: 'newSighting', day })}>{t.recordSighting}</Button>
          {day === after && why}
        </>
      );
    } else if (last?.hefsek && date >= last.hefsek.date) {
      main = <More title={t.sawSighting}>{why}<TooEarlyChoices cycle={last} day={day} open={open} /></More>;
    } else main = why;
  }

  // On the night of the immersion, and on a night it was moved from: why it was moved.
  const { immersion } = result;
  const moved = immersion?.postponed.filter((p) => day === immersion.eveningDay || day === p.eveningDay) ?? [];

  // From the day of the hefsek to the last clean day she would look for the date.
  const asks = result.immersionNeedsRabbi && last?.hefsek !== undefined && date >= last.hefsek.date && day <= dayFromIso(last.hefsek.date) + 7;

  const empty = sightings.length + onot.length + notes.length + observations.length === 0 && !withHefsek && clean === null && facts.length === 0;
  return (
    <Sheet title={`${weekdayText(day)}, ${civilDateText(day)}`} onClose={onClose}>
      <div>
        <p class="day-hebrew">{hebrewOfDay(day)}</p>
        <SunLine date={date} location={activeLocation(data)} />
        {facts.length > 0 && <p>{facts.join(', ')}</p>}
        {moved.map((p) => (
          <p key={p.eveningDay}>{fill(p.reason === 'expectedOnah' ? t.postponedOnah : t.postponedFast, { date: shownDate(p.eveningDay) })}</p>
        ))}
        {clean !== null && <p>{fill(t.cleanDay, { n: clean })}</p>}
        {asks && <Notice tone="warning">{t.immersionAskWhy}</Notice>}
        {day === immersion?.eveningDay && sameNightTexts(data.customOnot, result).map((text) => <Notice key={text} tone="warning">{text}</Notice>)}
        {info.words.includes('ovulation') && <p class="hint">{t.ovulationNote}</p>}
      </div>
      {/* On a clean day the checks are what she came for. */}
      {clean !== null && <Checks day={day} />}
      {main}
      {sightings.map((x) => <SightingRecord key={x.id} cycle={x} open={open} />)}
      {withHefsek && (
        <article class="record">
          <div class="row-text"><strong>{c.hefsek}</strong></div>
          <IconButton icon="pencil" label={t.editHefsek} onClick={() => open({ type: 'editHefsek', id: withHefsek.id })} />
          <IconButton icon="trash" label={`${c.delete}: ${c.hefsek}`} onClick={() => void deleteHefsek(withHefsek)} />
        </article>
      )}
      {onot.length > 0 && (
        <div class="rows">
          {onot.map((b) => {
            if (b.separation) return <SeparationCard key={b.start} separation={b.separation} />;
            const custom = b.custom!;
            const times = customOnahTimes(custom, activeLocation(data));
            return (
              <CustomOnahCard key={custom.id} onah={custom} from={times.from} to={times.to}>
                <IconButton icon="trash" label={`${c.delete}: ${custom.name}`} onClick={() => void deleteCustomOnah(custom.id)} />
              </CustomOnahCard>
            );
          })}
        </div>
      )}
      {notes.length + observations.length > 0 && (
        <div class="rows">
          {notes.map((n) => <Row key={n.id} icon="pencil" title={n.text} value={c.note} onClick={() => open({ type: 'note', id: n.id, day })} />)}
          {observations.map((o) => (
            <Row
              key={o.id} icon="info" title={o.text || observationName(o.type)}
              value={[o.text && observationName(o.type), o.answered && t.obsAnswered].filter(Boolean).join(', ')}
              onClick={() => open({ type: 'observation', id: o.id, day })}
            />
          ))}
        </div>
      )}
      {empty && <p class="hint">{t.nothing}</p>}
      {adding ? (
        <div class="rows">
          <Row icon="pencil" title={t.addNote} onClick={() => open({ type: 'note', day })} />
          <Row icon="plus" title={t.addCustom} onClick={() => open({ type: 'custom', day })} />
          <Row icon="info" title={t.addObservation} onClick={() => open({ type: 'observation', day })} />
        </div>
      ) : <div><Button icon="plus" onClick={() => setAdding(true)}>{c.add}</Button></div>}
    </Sheet>
  );
}
