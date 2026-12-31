import { useState } from 'preact/hooks';
import { dayFromIso } from '../../../engine/src/index.ts';
import { newId, type Note } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { hebrewOfDay, isoText } from '../../i18n/dates.ts';
import { texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { Button, Field, revealError, Sheet, TextArea, toast, useChanged } from '../../ui/kit.tsx';
import { doneToast } from '../calendar/actions.tsx';

/** Without `note` a new one is written, for `date`. Deleting is immediate and can be undone. */
export function NoteEditor({ note, date: startDate, onClose }: { note?: Note; date: string; onClose: () => void }) {
  const store = useStore();
  const t = texts(calendarStrings);
  const c = texts(common);
  const [date, setDate] = useState(note?.date ?? startDate);
  const [text, setText] = useState(note?.text ?? '');
  const [tried, setTried] = useState(false);
  const changed = useChanged(date, text);

  const save = (): void => {
    setTried(true);
    if (!text.trim() || !date) return revealError();
    const entry: Note = { id: note?.id ?? newId(), date, text: text.trim() };
    store.record(note ? 'editNote' : 'addNote', (d) => {
      d.notes = note ? d.notes.map((n) => (n.id === note.id ? entry : n)) : [...d.notes, entry];
    }, date);
    toast(c.saved);
    onClose();
  };
  const remove = (): void => {
    store.record('deleteNote', (d) => { d.notes = d.notes.filter((n) => n.id !== note!.id); }, note!.date);
    doneToast(t.noteDeleted);
    onClose();
  };
  return (
    <Sheet
      title={note ? t.noteEdit : t.noteNew} onClose={onClose} unsaved={changed && c.unsavedText}
      footer={(
        <>
          <Button kind="primary" onClick={save}>{c.save}</Button>
          {note && <Button icon="trash" onClick={remove}>{c.delete}</Button>}
        </>
      )}
    >
      <TextArea
        label={c.text} value={text} data-autofocus onInput={(e) => setText(e.currentTarget.value)}
        {...(tried && !text.trim() ? { error: t.textRequired } : {})}
      />
      <Field
        label={c.date} type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)}
        {...(date ? { hint: `${isoText(date)}, ${hebrewOfDay(dayFromIso(date))}` } : tried ? { error: t.dateRequired } : {})}
      />
    </Sheet>
  );
}
