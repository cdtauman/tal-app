import { useState } from 'preact/hooks';
import { dayFromIso, isoFromDay } from '../../../engine/src/index.ts';
import { useStore } from '../../core/store.ts';
import { hebrewOfDay, isoText } from '../../i18n/dates.ts';
import { plural, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { vestotStrings } from '../../i18n/strings/vestot.ts';
import { todayHere } from '../../logic/calendar.ts';
import { Button, Empty, Section } from '../../ui/kit.tsx';
import { NoteEditor } from './NoteEditor.tsx';
import { ObservationEditor, observationName } from './ObservationEditor.tsx';

type Editing = { type: 'note' | 'observation'; id: string | null };

export function NotesView() {
  const store = useStore();
  const t = texts(vestotStrings);
  const [editing, setEditing] = useState<Editing | null>(null);
  const { notes, observations } = store.data;
  const newest = <T extends { date: string }>(list: readonly T[]): T[] => [...list].sort((a, b) => b.date.localeCompare(a.date));
  const today = isoFromDay(todayHere(store.data));
  const dates = (date: string): string => `${isoText(date)}, ${hebrewOfDay(dayFromIso(date))}`;
  const note = editing?.type === 'note' ? notes.find((n) => n.id === editing.id) : undefined;
  const item = editing?.type === 'observation' ? observations.find((o) => o.id === editing.id) : undefined;
  const close = (): void => setEditing(null);
  return (
    <>
      <Section {...(notes.length > 0 ? { hint: plural(t.notesCount, notes.length) } : {})}>
        {notes.length === 0 ? <Empty>{t.notesEmpty}</Empty> : (
          <ul class="rows">
            {newest(notes).map((n) => (
              <li key={n.id}>
                <button type="button" class="note" onClick={() => setEditing({ type: 'note', id: n.id })}>
                  <span class="row-value">{dates(n.date)}</span>
                  <span class="note-text">{n.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div class="button-row"><Button kind="primary" icon="plus" onClick={() => setEditing({ type: 'note', id: null })}>{t.addNote}</Button></div>
      </Section>
      <Section title={t.observations} hint={t.observationsHint}>
        {observations.length === 0 ? <Empty>{t.observationsEmpty}</Empty> : (
          <ul class="rows">
            {newest(observations).map((o) => (
              <li key={o.id}>
                <button type="button" class="note" onClick={() => setEditing({ type: 'observation', id: o.id })}>
                  <span class="row-value">{dates(o.date)}{o.time ? `, ${o.time}` : ''}</span>
                  <strong>{observationName(o.type)}</strong>
                  {o.text && <span class="note-text">{o.text}</span>}
                  <span class={o.answered ? 'row-value' : 'waiting'}>{o.answered ? o.answer || texts(calendarStrings).obsAnswered : t.waiting}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div class="button-row"><Button icon="plus" onClick={() => setEditing({ type: 'observation', id: null })}>{t.addObservation}</Button></div>
      </Section>
      {editing?.type === 'note' && <NoteEditor {...(note ? { note } : {})} date={today} onClose={close} />}
      {editing?.type === 'observation' && <ObservationEditor {...(item ? { item } : {})} date={today} onClose={close} />}
    </>
  );
}
