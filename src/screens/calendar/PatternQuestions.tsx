/** Windows about patterns. A question without an answer returns on every visit to the calendar. */
import { useState } from 'preact/hooks';
import type { PatternAnswer, Question, SkippingAlert } from '../../../engine/src/index.ts';
import { newId } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { hebrewDayText } from '../../i18n/dates.ts';
import { fill, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { questionStrings } from '../../i18n/strings/questions.ts';
import { patternText } from '../../logic/explain.ts';
import { Button, Notice, Sheet, toast } from '../../ui/kit.tsx';

type Texts = Record<keyof (typeof questionStrings)['he'], string>;

interface Window {
  title: string;
  body: string;
  answers: { answer: PatternAnswer; label: string; help: string }[];
}

function windowFor(q: Question, t: Texts): Window {
  const pattern = patternText(q.pattern);
  switch (q.kind) {
    case 'establish':
      return {
        title: t.establishTitle, body: fill(t.establishBody, { pattern, n: q.sightings }),
        answers: [{ answer: 'accept', label: t.accept, help: t.acceptHelp }, { answer: 'reject', label: t.reject, help: t.rejectHelp }],
      };
    case 'suggestDormant':
      return {
        title: t.dormantTitle, body: fill(t.dormantBody, { pattern, n: q.emptyPasses }),
        answers: [
          { answer: 'makeDormant', label: t.makeDormant, help: t.dormantHelp }, { answer: 'keepActive', label: t.keepActive, help: t.keepHelp },
        ],
      };
    case 'suggestUproot':
      return {
        title: t.uprootTitle, body: fill(t.uprootBody, { pattern, n: q.deviations }),
        answers: [{ answer: 'remove', label: t.remove, help: t.removeHelp }, { answer: 'keepActive', label: t.keepActive, help: t.keepFixedHelp }],
      };
    case 'matchesDormant':
      return {
        title: t.revivedTitle, body: fill(t.revivedBody, { pattern }),
        answers: [{ answer: 'accept', label: t.revive, help: t.reviveHelp }, { answer: 'reject', label: t.stay, help: t.stayHelp }],
      };
  }
}

export function PatternQuestions() {
  const store = useStore();
  const t = texts(questionStrings);
  /** Questions put off during this visit. */
  const [later, setLater] = useState<readonly string[]>([]);
  const id = (q: Question): string => `${q.kind}|${q.key}`;
  const q = store.result.questions.find((x) => !later.includes(id(x)));
  if (!q) return null;
  const { title, body, answers } = windowFor(q, t);
  const putOff = (): void => setLater([...later, id(q)]);
  const reply = (answer: PatternAnswer): void => {
    const last = store.data.cycles[store.data.cycles.length - 1]!;
    store.record('answerPattern', (d) => {
      d.cycles[d.cycles.length - 1]!.decisions.push({ id: newId(), question: q.kind, pattern: q.key, answer });
    }, last.date);
    toast(t.saved);
  };
  return (
    <Sheet key={id(q)} title={title} onClose={putOff} footer={<Button onClick={putOff}>{t.later}</Button>}>
      <p>{body}</p>
      {answers.map((a) => (
        <div class="answer" key={a.answer}>
          <Button onClick={() => reply(a.answer)}>{a.label}</Button>
          <p class="hint">{a.help}</p>
        </div>
      ))}
      <p class="hint">{t.laterHint}</p>
    </Sheet>
  );
}

export function SkippingNotice({ alert }: { alert: SkippingAlert }) {
  const [open, setOpen] = useState(false);
  const t = texts(questionStrings);
  return (
    <Notice tone="warning">
      <strong>{t.skippingTitle}</strong>
      <p>{fill(t.skippingBody, { days: alert.hebrewDays.map((d) => hebrewDayText(d)).join(', ') })}</p>
      {open ? <p>{texts(calendarStrings).skippingMore}</p> : <button type="button" class="link" onClick={() => setOpen(true)}>{t.whatItMeans}</button>}
    </Notice>
  );
}
