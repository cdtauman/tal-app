/** All the sightings, newest first. */
import { useState } from 'preact/hooks';
import { dayFromIso, onahDay, onahOfTime, onahPart } from '../../../engine/src/index.ts';
import type { StoredCycle } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { civilDateText, hebrewOfDay, isoText, weekdayText } from '../../i18n/dates.ts';
import { fill, plural, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { vestotStrings } from '../../i18n/strings/vestot.ts';
import { cycleTime, partName } from '../../logic/explain.ts';
import { todayHere } from '../../logic/calendar.ts';
import { Icon } from '../../ui/icons.tsx';
import { ImmersionNotes } from '../../ui/ImmersionNotes.tsx';
import { Button, Empty, IconButton } from '../../ui/kit.tsx';
import { goTo } from '../../ui/nav.ts';
import { SightingForm } from '../calendar/SightingForm.tsx';
import { PrintPage } from '../contact/FilePages.tsx';
import { MessagePage } from '../contact/MessagePage.tsx';

function CycleRow({ cycle, interval, immersion, passed, onEdit }: {
  cycle: StoredCycle; interval: number | undefined;
  /** The evening of the immersion that the app calculated after this sighting. */
  immersion: number | undefined; passed: boolean; onEdit: () => void;
}) {
  const cal = texts(calendarStrings);
  const t = texts(vestotStrings);
  const civil = dayFromIso(cycle.date);
  const onah = onahOfTime(civil, cycle.time, cycle.location);
  return (
    <li class="cycle">
      <button type="button" onClick={onEdit}>
        <span class="cycle-dates">
          <strong>{weekdayText(civil)}, {civilDateText(civil)}</strong>
          <span class="cycle-hebrew">{hebrewOfDay(onahDay(onah))}</span>
          <span class="row-value">{cycleTime(cycle)}, {partName(onahPart(onah))}, {cycle.location.name}</span>
          <span class="row-value">{cycle.hefsek ? fill(t.hefsekOn, { date: isoText(cycle.hefsek.date) }) : t.noHefsek}</span>
          {immersion !== undefined && (
            <span class="row-value">{fill(passed ? cal.immersionPassed : cal.immersionIs, { date: civilDateText(immersion) })}</span>
          )}
          {cycle.note && <span class="cycle-note">{cycle.note}</span>}
        </span>
        <span class="cycle-interval">
          {interval === undefined ? <span class="row-value">{t.noInterval}</span> : (
            <><span class="cycle-days">{interval}</span><span class="row-value">{t.intervalLabel}</span></>
          )}
        </span>
        <Icon name="pencil" size={18} />
        <span class="visually-hidden">{t.editHint}</span>
      </button>
    </li>
  );
}

export function HistoryView() {
  const store = useStore();
  const t = texts(vestotStrings);
  const c = texts(calendarStrings);
  const [editing, setEditing] = useState<string | null>(null);
  const [sending, setSending] = useState<'mail' | 'print' | null>(null);
  const { cycles } = store.data;
  if (cycles.length === 0) {
    return <><Empty>{t.historyEmpty}</Empty><Button kind="primary" onClick={() => goTo('calendar')}>{t.toCalendar}</Button></>;
  }
  const intervals = new Map(store.result.cycles.map((c) => [c.sighting.id, c.intervalDays]));
  const newest = cycles[cycles.length - 1]!.id;
  const immersionOf = (id: string): number | undefined =>
    (id === newest ? store.result.immersion?.eveningDay : store.pastImmersions.get(id));
  const today = todayHere(store.data);
  const edited = cycles.find((c) => c.id === editing);
  return (
    <>
      <div class="history-head">
        <p class="hint">{plural(t.count, cycles.length)}</p>
        <IconButton icon="mail" label={c.menuSend} onClick={() => setSending('mail')} />
        <IconButton icon="print" label={c.menuPrint} onClick={() => setSending('print')} />
      </div>
      <ImmersionNotes />
      <ol class="rows">
        {[...cycles].reverse().flatMap((c) => [
          <CycleRow key={c.id} cycle={c} interval={intervals.get(c.id)} immersion={immersionOf(c.id)} passed={(immersionOf(c.id) ?? 0) < today} onEdit={() => setEditing(c.id)} />,
          ...(c.birth ? [<li key={`${c.id}-birth`} class="birth-line"><span>{t.birthLine}</span></li>] : []),
        ])}
      </ol>
      {edited && (
        <SightingForm cycle={edited} day={dayFromIso(edited.date)} onClose={() => setEditing(null)} onSaved={() => setEditing(null)} />
      )}
      {sending === 'mail' && <MessagePage kind="rabbi" withHistory onBack={() => setSending(null)} />}
      {sending === 'print' && <PrintPage onBack={() => setSending(null)} />}
    </>
  );
}
