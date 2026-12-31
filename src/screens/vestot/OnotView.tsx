/** The expected onot by kind, each with its reason. */
import { useState } from 'preact/hooks';
import { isoFromDay, type ExpectedOnah, type OnahKind, type PatternAnswer } from '../../../engine/src/index.ts';
import { useStore } from '../../core/store.ts';
import { isoText } from '../../i18n/dates.ts';
import { fill, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { vestotStrings } from '../../i18n/strings/vestot.ts';
import { activeLocation, allPassed, customOnahTimes, todayHere } from '../../logic/calendar.ts';
import { kindName, patternText, sightingDateText } from '../../logic/explain.ts';
import { CustomOnahCard, KindMark, OnahCard } from '../../ui/OnahCard.tsx';
import { Button, confirmAction, Empty, IconButton, Notice, Section, Toggle } from '../../ui/kit.tsx';
import { deleteCustomOnah, doneToast } from '../calendar/actions.tsx';
import { CustomOnahEditor } from '../calendar/CustomOnahEditor.tsx';

const KINDS: readonly OnahKind[] = ['onahBeinonit', 'dayOfMonth', 'interval', 'fixed'];

function KindSection({ kind, onot, open }: { kind: OnahKind; onot: readonly ExpectedOnah[]; open: boolean }) {
  const store = useStore();
  const t = texts(vestotStrings);
  const today = todayHere(store.data);
  const { fixed, cycles } = store.result;
  return (
    <section class="section">
      <h2 class="kind-title"><KindMark kind={kind} />{kindName(kind)}</h2>
      {kind === 'fixed' && fixed && (
        <p>
          {fill(t.fixedState, {
            pattern: patternText(fixed.pattern), state: fixed.state === 'active' ? t.fixedActive : t.fixedDormant,
            date: sightingDateText(cycles[fixed.anchor]!),
          })}
        </p>
      )}
      {onot.length > 0 && (
        <div class="rows">
          {onot.map((o) => (
            <OnahCard key={`${o.orZarua}${o.first}${open}`} onah={o} open={open} passed={o.to.day < today} grouped />
          ))}
        </div>
      )}
    </section>
  );
}

function Answers() {
  const store = useStore();
  const t = texts(vestotStrings);
  const c = texts(common);
  const given = store.data.cycles.flatMap((cycle) => cycle.decisions.map((d) => ({ cycle, d }))).reverse();
  if (given.length === 0) return null;
  const answerText = (a: PatternAnswer): string => t[`answer${a[0]!.toUpperCase()}${a.slice(1)}` as `answer${Capitalize<PatternAnswer>}`];
  const patterns = new Map([...store.result.questions.map((q) => [q.key, q.pattern] as const),
    ...(store.result.fixed ? [[store.result.fixed.key, store.result.fixed.pattern] as const] : [])]);
  const remove = async (id: string): Promise<void> => {
    if (!(await confirmAction({ title: t.deleteAnswerTitle, body: <p>{t.answersHint}</p>, confirm: c.delete, danger: true }))) return;
    store.record('answerPattern', (d) => { for (const x of d.cycles) x.decisions = x.decisions.filter((y) => y.id !== id); });
    doneToast(t.answerDeleted);
  };
  return (
    <Section title={t.answers} hint={t.answersHint}>
      <div class="rows">
        {given.map(({ cycle, d }) => {
          const pattern = patterns.get(d.pattern);
          return (
            <div class="record-row" key={d.id}>
              <span class="row-text">
                <span class="row-title">{answerText(d.answer)}</span>
                <span class="row-value">{pattern ? `${patternText(pattern)}, ` : ''}{isoText(cycle.date)}</span>
              </span>
              <IconButton icon="trash" label={t.deleteAnswer} onClick={() => void remove(d.id)} />
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export function OnotView() {
  const store = useStore();
  const { data, result } = store;
  const t = texts(vestotStrings);
  const c = texts(common);
  const cal = texts(calendarStrings);
  const [details, setDetails] = useState(false);
  const [adding, setAdding] = useState(false);
  // A kind with nothing in it is only named, in one line at the end.
  const filled = (kind: OnahKind): boolean => result.expected.some((o) => o.kind === kind) || (kind === 'fixed' && result.fixed !== null);
  const empty = [...KINDS.filter((kind) => !filled(kind)).map((kind) => kindName(kind)), ...(data.customOnot.length === 0 ? [c.custom] : [])];
  return (
    <>
      {allPassed(result, todayHere(data)) && <Notice tone="warning">{cal.allPassed}</Notice>}
      {data.settings.manualMode && <Notice tone="warning">{t.manual}</Notice>}
      <div class="rows"><Toggle label={t.showDetails} checked={details} onChange={setDetails} /></div>
      {KINDS.filter(filled).map((kind) => <KindSection key={kind} kind={kind} open={details} onot={result.expected.filter((o) => o.kind === kind)} />)}
      <section class="section">
        {data.customOnot.length > 0 && <h2 class="kind-title"><KindMark kind="custom" />{c.custom}</h2>}
        {data.customOnot.length > 0 && (
          <div class="rows">
            {data.customOnot.map((o) => {
              const times = customOnahTimes(o, activeLocation(data));
              return (
                <CustomOnahCard key={o.id} onah={o} from={times.from} to={times.to}>
                  <IconButton icon="trash" label={`${c.delete}: ${o.name}`} onClick={() => void deleteCustomOnah(o.id)} />
                </CustomOnahCard>
              );
            })}
          </div>
        )}
        {!data.settings.manualMode && empty.length > 0 && <Empty>{fill(t.noneNow, { kinds: empty.join(', ') })}</Empty>}
        <div class="button-row"><Button icon="plus" onClick={() => setAdding(true)}>{cal.customNew}</Button></div>
      </section>
      <Answers />
      {adding && <CustomOnahEditor date={isoFromDay(todayHere(data))} onClose={() => setAdding(false)} />}
    </>
  );
}
