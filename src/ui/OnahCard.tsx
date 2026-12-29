/** One expected onah, with the reason it is shown. Used by the calendar and by the list of vesatot. */
import { useState } from 'preact/hooks';
import { onahDay, onahPart, POLICY, type ExpectedOnah, type LocalMoment, type OnahKind } from '../../engine/src/index.ts';
import type { CustomOnah } from '../core/model.ts';
import { useStore } from '../core/store.ts';
import { civilDateShort, hebrewOfDay, momentLong, timeText, weekdayText } from '../i18n/dates.ts';
import { fill, texts } from '../i18n/index.ts';
import { calendarStrings } from '../i18n/strings/calendar.ts';
import { common } from '../i18n/strings/common.ts';
import { policyText } from '../i18n/strings/policy.ts';
import { explainOnah, kindLetter, kindName, partName } from '../logic/explain.ts';

export function KindMark({ kind }: { kind: OnahKind | 'orZarua' | 'custom' | 'note' }) {
  return <span class={`mark k-${kind} ${kind === 'orZarua' ? 'mark-orZarua' : ''}`} aria-hidden="true">{kindLetter(kind)}</span>;
}

/** The beginning and the end; the date is written once when both are on the same day. */
export function spanText(from: LocalMoment, to: LocalMoment): string {
  const t = texts(calendarStrings);
  return from.day === to.day
    ? fill(t.spanDay, { date: `${weekdayText(from.day)} ${civilDateShort(from.day)}`, from: timeText(from), to: timeText(to) })
    : fill(t.spanDays, { from: momentLong(from), to: momentLong(to) });
}

export const onahTitle = (o: ExpectedOnah): string => (o.orZarua ? texts(common).orZarua : kindName(o.kind));

/** Night, day or both, and the Hebrew date, which is not the civil one when the onah begins in the evening. */
export const onahPlace = (o: ExpectedOnah): string =>
  `${o.first === o.last ? partName(onahPart(o.first)) : texts(calendarStrings).wholeDay}, ${hebrewOfDay(onahDay(o.first), undefined, false)}`;

export function OnahCard({ onah, open: startOpen = false }: { onah: ExpectedOnah; open?: boolean }) {
  const { result } = useStore();
  const [open, setOpen] = useState(startOpen);
  const uncertain = onah.policies.filter((key) => POLICY[key].confidence !== 'confirmed');
  return (
    <article class="onah">
      <button type="button" class="onah-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <KindMark kind={onah.orZarua ? 'orZarua' : onah.kind} />
        <span class="row-text">
          <strong class="row-title">{onahTitle(onah)}</strong>
          <span>{onahPlace(onah)}</span>
          <span class="row-value">{spanText(onah.from, onah.to)}</span>
        </span>
        <span class="onah-why">{texts(calendarStrings).why}</span>
      </button>
      {open && (
        <div class="onah-reasons">
          {explainOnah(onah, result.cycles).map((line) => <p key={line}>{line}</p>)}
          {uncertain.length > 0 && (
            <div class="onah-open">
              <strong>{texts(common).unconfirmedRule}</strong>
              {uncertain.map((key) => <p key={key}>{policyText(key)}</p>)}
            </div>
          )}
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
        <KindMark kind="custom" />
        <span class="row-text">
          <span class="row-title">{onah.name}</span>
          <span class="row-value">{spanText(from, to)}</span>
        </span>
        {children}
      </div>
    </article>
  );
}
