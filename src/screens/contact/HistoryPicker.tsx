/** Which part of the records goes into a message, a printed page or a file. */
import { useMemo, useState } from 'preact/hooks';
import { dayFromIso, isoFromDay } from '../../../engine/src/index.ts';
import type { Store } from '../../core/store.ts';
import { civilDateText } from '../../i18n/dates.ts';
import { plural, texts } from '../../i18n/index.ts';
import { contactStrings } from '../../i18n/strings/contact.ts';
import { todayHere } from '../../logic/calendar.ts';
import { fullRange, history, summary } from '../../logic/exports.ts';
import { Checkbox, Choice, Field } from '../../ui/kit.tsx';

export interface HistoryChoice {
  what: 'history' | 'summary';
  from: string;
  to: string;
  notes: boolean;
  questions: boolean;
}

/** Everything recorded, without the personal notes. */
export function useHistoryChoice(store: Store, what: HistoryChoice['what'] = 'history') {
  const first = useMemo<HistoryChoice>(() => {
    const all = fullRange(store.data, todayHere(store.data));
    return { what, from: isoFromDay(all.from), to: isoFromDay(all.to), notes: false, questions: false };
  }, []);
  return useState(first);
}

const isDate = (iso: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(iso);
export const rangeIsValid = (c: HistoryChoice): boolean => isDate(c.from) && isDate(c.to) && c.from <= c.to;

export const chosenCount = (store: Store, c: HistoryChoice): number =>
  rangeIsValid(c) ? store.data.cycles.filter((x) => x.date >= c.from && x.date <= c.to).length : 0;

export function rangeText(store: Store, c: HistoryChoice): string {
  const [from, to] = [c.from, c.to].map((d) => civilDateText(dayFromIso(d)));
  return `${from} – ${to} (${plural(texts(contactStrings).reviewCount, chosenCount(store, c))})`;
}

export function writeHistory(store: Store, c: HistoryChoice, format: 'text' | 'html'): string {
  const options = { range: { from: dayFromIso(c.from), to: dayFromIso(c.to) }, notes: c.notes, questions: c.questions };
  return (c.what === 'summary' ? summary : history)(store.data, store.result, todayHere(store.data), options, format);
}

export function HistoryPicker({ value, onChange, kinds = true }: {
  value: HistoryChoice; onChange: (v: HistoryChoice) => void;
  /** Off where only the plain history makes sense, as in a table file. */
  kinds?: boolean;
}) {
  const t = texts(contactStrings);
  const set = (change: Partial<HistoryChoice>): void => onChange({ ...value, ...change });
  return (
    <div class="history-picker">
      {kinds && (
        <Choice
          label={t.what} value={value.what} onChange={(what) => set({ what })}
          options={[{ value: 'history', label: t.history }, { value: 'summary', label: t.summary, hint: t.summaryHint }]}
        />
      )}
      <div class="field-pair">
        <Field label={t.from} type="date" value={value.from} onInput={(e) => set({ from: e.currentTarget.value })} />
        <Field label={t.until} type="date" value={value.to} onInput={(e) => set({ to: e.currentTarget.value })} />
      </div>
      {!rangeIsValid(value) && <p class="error" role="alert">{t.rangeBad}</p>}
      <Checkbox label={t.withNotes} checked={value.notes} onChange={(notes) => set({ notes })} />
      {kinds && value.what === 'summary' && (
        <Checkbox label={t.withQuestions} checked={value.questions} onChange={(questions) => set({ questions })} />
      )}
    </div>
  );
}
