import { useState } from 'preact/hooks';
import { newId, type Observation } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { Button, Checkbox, Choice, Field, revealError, Sheet, TextArea, toast, useChanged } from '../../ui/kit.tsx';
import { doneToast } from '../calendar/actions.tsx';
import { askAbout } from '../contact/AskRabbi.tsx';

export function observationName(type: Observation['type']): string {
  const t = texts(calendarStrings);
  return { stain: t.obsStain, unclearCheck: t.obsCheck, question: t.obsQuestion }[type];
}

/** Something to ask a rabbi about. It never affects the calculation. */
export function ObservationEditor({ item, date: startDate, onClose }: { item?: Observation; date: string; onClose: () => void }) {
  const store = useStore();
  const t = texts(calendarStrings);
  const c = texts(common);
  const [type, setType] = useState<Observation['type']>(item?.type ?? 'question');
  const [date, setDate] = useState(item?.date ?? startDate);
  const [time, setTime] = useState(item?.time ?? '');
  const [text, setText] = useState(item?.text ?? '');
  const [answered, setAnswered] = useState(item?.answered ?? false);
  const [answer, setAnswer] = useState(item?.answer ?? '');

  const [tried, setTried] = useState(false);
  const changed = useChanged(type, date, time, text, answered, answer);
  /** A stain or a check says enough by itself. */
  const noText = type === 'question' && !text.trim();
  const save = (send: boolean): void => {
    setTried(true);
    if (!date || noText) return revealError();
    const entry: Observation = {
      id: item?.id ?? newId(), date, type, text: text.trim(), answered,
      ...(time ? { time } : {}), ...(answered && answer.trim() ? { answer: answer.trim() } : {}),
    };
    store.record(item ? 'editObservation' : 'addObservation', (d) => {
      d.observations = item ? d.observations.map((o) => (o.id === item.id ? entry : o)) : [...d.observations, entry];
    }, date);
    toast(c.saved, answered || send ? undefined : { label: t.obsSend, run: () => askAbout(entry) });
    if (send) askAbout(entry);
    onClose();
  };
  const remove = (): void => {
    store.record('deleteObservation', (d) => { d.observations = d.observations.filter((o) => o.id !== item!.id); }, item!.date);
    doneToast(t.deleted);
    onClose();
  };
  return (
    <Sheet
      title={item ? t.obsEdit : t.obsNew} onClose={onClose} unsaved={changed && c.unsavedText}
      footer={(
        <>
          <Button kind="primary" onClick={() => save(false)}>{c.save}</Button>
          {item && <Button icon="trash" onClick={remove}>{c.delete}</Button>}
        </>
      )}
    >
      <p class="hint">{t.obsIntro}</p>
      <Choice
        label={t.obsType} value={type} onChange={setType}
        options={(['stain', 'unclearCheck', 'question'] as const).map((value) => ({ value, label: observationName(value) }))}
      />
      <div class="field-pair">
        <Field label={c.date} type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} {...(tried && !date ? { error: t.dateRequired } : {})} />
        <Field label={c.time} type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)} />
      </div>
      <TextArea label={c.text} value={text} onInput={(e) => setText(e.currentTarget.value)} {...(tried && noText ? { error: t.textRequired } : {})} />
      <div class="rows"><Checkbox label={t.obsAnswered} checked={answered} onChange={setAnswered} /></div>
      {!answered && <Button icon="mail" onClick={() => save(true)}>{t.obsSaveSend}</Button>}
      {answered && <TextArea label={t.obsAnswer} value={answer} onInput={(e) => setAnswer(e.currentTarget.value)} />}
    </Sheet>
  );
}
