import { useState } from 'preact/hooks';
import { dayFromIso, type OnahPart } from '../../../engine/src/index.ts';
import { newId } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { civilDateText } from '../../i18n/dates.ts';
import { fill, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { activeLocation, customOnahTimes } from '../../logic/calendar.ts';
import { sameNightTexts } from '../../logic/immersionNotes.ts';
import { spanText } from '../../ui/OnahCard.tsx';
import { Button, Field, Notice, revealError, Segmented, Sheet, useChanged } from '../../ui/kit.tsx';
import { doneToast } from './actions.tsx';

export function CustomOnahEditor({ date: startDate, onClose }: { date: string; onClose: () => void }) {
  const store = useStore();
  const t = texts(calendarStrings);
  const c = texts(common);
  const [name, setName] = useState('');
  const [date, setDate] = useState(startDate);
  const [part, setPart] = useState<OnahPart>('night');

  let span = '';
  try {
    const times = customOnahTimes({ id: '', date, part, name }, activeLocation(store.data));
    span = spanText(times);
  } catch {
    // An unfinished date, or a place without sunset that day: nothing to show yet.
  }
  const [tried, setTried] = useState(false);
  const changed = useChanged(name, date, part);
  const save = (): void => {
    setTried(true);
    if (!name.trim() || !span) return revealError();
    store.record('addCustomOnah', (d) => { d.customOnot.push({ id: newId(), date, part, name: name.trim() }); }, date);
    doneToast(c.saved);
    onClose();
  };
  return (
    <Sheet
      title={t.customNew} onClose={onClose} unsaved={changed && c.unsavedText}
      footer={<><Button kind="primary" onClick={save}>{c.save}</Button><Button onClick={onClose}>{c.cancel}</Button></>}
    >
      <p class="hint">{t.customIntro}</p>
      <Field label={c.name} value={name} maxLength={60} data-autofocus onInput={(e) => setName(e.currentTarget.value)} {...(tried && !name.trim() ? { error: t.nameRequired } : {})} />
      <Field
        label={c.date} type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)}
        {...(tried && !span ? { error: date ? t.problemSun : t.dateRequired } : {})}
      />
      <Segmented
        label={t.customPart} value={part} onChange={setPart}
        options={[{ value: 'night', label: c.nightOnah }, { value: 'day', label: c.dayOnah }]}
      />
      {part === 'night' && date && <p class="hint">{fill(t.customNight, { date: civilDateText(dayFromIso(date) - 1) })}</p>}
      {span && <p>{span}</p>}
      {span && sameNightTexts([{ id: '', date, part, name }], store.result).map((text) => <Notice key={text} tone="warning">{text}</Notice>)}
    </Sheet>
  );
}
