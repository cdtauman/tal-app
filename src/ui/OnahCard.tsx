/** The times of separation, and the onot they are made of with the reason for each. */
import { useState } from 'preact/hooks';
import { onahDay, onahPart, POLICY, type ExpectedOnah, type LocalMoment, type OnahIndex } from '../../engine/src/index.ts';
import type { CustomOnah } from '../core/model.ts';
import { useStore } from '../core/store.ts';
import { civilDateNoYear, dayBrief, hebrewOfDay, momentBrief, timeText, weekdayText } from '../i18n/dates.ts';
import { fill, texts } from '../i18n/index.ts';
import { calendarStrings } from '../i18n/strings/calendar.ts';
import { vestotStrings } from '../i18n/strings/vestot.ts';
import { common } from '../i18n/strings/common.ts';
import { policyText } from '../i18n/strings/policy.ts';
import type { Separation } from '../logic/calendar.ts';
import { explainOnah, kindName, partName } from '../logic/explain.ts';

interface Span {
  from: LocalMoment;
  to: LocalMoment;
}

/** The beginning and the end; the date is written once when both are on the same day. */
export function spanText({ from, to }: Span): string {
  const t = texts(calendarStrings);
  return from.day === to.day
    ? fill(t.spanDay, { date: dayBrief(from.day), from: timeText(from), to: timeText(to) })
    : fill(t.spanDays, { from: momentBrief(from), to: momentBrief(to) });
}

/** The same without the days of the week, under a line that says them. */
function datesText({ from, to }: Span): string {
  const t = texts(calendarStrings);
  const moment = (m: LocalMoment): string => `${civilDateNoYear(m.day)}, ${timeText(m)}`;
  return from.day === to.day
    ? fill(t.spanDay, { date: civilDateNoYear(from.day), from: timeText(from), to: timeText(to) })
    : fill(t.spanDays, { from: moment(from), to: moment(to) });
}

/** In words, as one would say it: from Sunday morning to Monday evening. */
function wordsText({ from, to, first, last }: Span & { first: OnahIndex; last: OnahIndex }): string {
  const t = texts(calendarStrings);
  const text = from.day === to.day && onahPart(first) === 'day'
    ? fill(t.rangeDay, { day: weekdayText(from.day) })
    : fill(t.rangeDays, {
      from: fill(onahPart(first) === 'day' ? t.morningOf : t.eveningOf, { day: weekdayText(from.day) }),
      to: fill(onahPart(last) === 'day' ? t.eveningOf : t.morningOf, { day: weekdayText(to.day) }),
    });
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

export const onahTitle = (o: ExpectedOnah): string => (o.orZarua ? texts(common).orZarua : kindName(o.kind));

/** Night, day or both. */
const onahPartText = (o: ExpectedOnah): string => (o.first === o.last ? partName(onahPart(o.first)) : texts(calendarStrings).wholeDay);

function Reasons({ onah }: { onah: ExpectedOnah }) {
  const { result } = useStore();
  const uncertain = onah.policies.filter((key) => POLICY[key].confidence !== 'confirmed');
  return (
    <>
      {explainOnah(onah, result.cycles).map((line) => <p key={line}>{line}</p>)}
      {uncertain.length > 0 && (
        <div class="onah-open">
          <strong>{texts(common).unconfirmedRule}</strong>
          {uncertain.map((key) => <p key={key}>{policyText(key)}</p>)}
        </div>
      )}
    </>
  );
}

function Head({ range, open, onToggle, children }: {
  range: Parameters<typeof wordsText>[0]; open: boolean; onToggle: () => void; children?: preact.ComponentChildren;
}) {
  return (
    <button type="button" class="onah-head" aria-expanded={open} onClick={onToggle}>
      <span class="row-text">
        <span class="onah-name"><strong>{wordsText(range)}</strong>{children}</span>
        <span class="onah-time num">{datesText(range)}</span>
      </span>
      <span class="onah-why">{texts(calendarStrings).why}</span>
    </button>
  );
}

/** One time of separation. The onot in it, by their names and with their own hours, open under it. */
export function SeparationCard({ separation }: { separation: Separation }) {
  const [open, setOpen] = useState(false);
  return (
    <article class="onah">
      <Head range={separation} open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <div class="onah-reasons">
          {separation.onot.map((o) => (
            <div class="onah-part" key={`${o.kind}${o.orZarua}${o.first}${o.last}`}>
              <h3>{onahTitle(o)}, {onahPartText(o)}</h3>
              {separation.onot.length > 1 && <p class="num">{spanText(o)}</p>}
              <Reasons onah={o} />
            </div>
          ))}
          <p class="hint">{texts(calendarStrings).onahMeaning}</p>
        </div>
      )}
    </article>
  );
}

/** One onah, under a title that names its kind. */
export function OnahCard({ onah, open: startOpen = false, passed = false }: { onah: ExpectedOnah; open?: boolean; passed?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <article class="onah">
      <Head range={onah} open={open} onToggle={() => setOpen(!open)}>
        {onah.orZarua && <span class="onah-tag">{texts(common).orZarua}</span>}
        {passed && <span class="onah-tag">{texts(vestotStrings).passed}</span>}
      </Head>
      {open && (
        <div class="onah-reasons">
          {/* The Hebrew date is not the civil one when the onah begins in the evening. */}
          <p><strong>{hebrewOfDay(onahDay(onah.first))}, {onahPartText(onah)}</strong></p>
          <Reasons onah={onah} />
        </div>
      )}
    </article>
  );
}

export function CustomOnahCard({ onah, from, to, children }: {
  onah: CustomOnah; from: LocalMoment; to: LocalMoment; children?: preact.ComponentChildren;
}) {
  return (
    <article class="onah">
      <div class="onah-head">
        <span class="row-text">
          <span class="onah-name"><strong>{onah.name}</strong><span class="onah-tag">{partName(onah.part)}</span></span>
          <span class="onah-time num">{spanText({ from, to })}</span>
        </span>
        {children}
      </div>
    </article>
  );
}
