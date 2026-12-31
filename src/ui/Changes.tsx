/** Shows what a change to the history or to the custom does to the coming onot, before it is saved. */
import { computeHistory, compareExpected } from '../core/history.ts';
import type { StoredCycle } from '../core/model.ts';
import { getStore } from '../core/store.ts';
import type { ExpectedOnah, MinhagSettings } from '../../engine/src/index.ts';
import { texts } from '../i18n/index.ts';
import { calendarStrings } from '../i18n/strings/calendar.ts';
import { More } from './kit.tsx';
import { onahTitle, spanText } from './OnahCard.tsx';

function List({ title, onot }: { title: string; onot: readonly ExpectedOnah[] }) {
  // Or zarua of two kinds can fall on the same night; here only the time matters.
  const shown = new Map(onot.map((o) => [`${onahTitle(o)}|${o.first}|${o.last}`, o]));
  if (shown.size === 0) return null;
  return (
    <div class="changes-group">
      <h3>{title}</h3>
      <ul>
        {[...shown].map(([key, o]) => (
          <li key={key}>
            <span><strong>{onahTitle(o)}</strong> {spanText(o)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Changes({ before, after }: { before: readonly ExpectedOnah[]; after: readonly ExpectedOnah[] }) {
  const t = texts(calendarStrings);
  const { added, removed } = compareExpected(before, after);
  if (added.length + removed.length === 0) return <p>{t.changesNone}</p>;
  return (
    <div class="changes">
      <p>{t.changesSome}</p>
      <More title={t.changesDetail}>
        <List title={t.changesRemoved} onot={removed} />
        <List title={t.changesAdded} onot={added} />
      </More>
    </div>
  );
}

/** The expected onot if the history or the custom were different. */
export function expectedWith(change: { cycles?: readonly StoredCycle[]; rules?: MinhagSettings }): ExpectedOnah[] {
  const { data, settings } = getStore();
  return computeHistory(change.cycles ?? data.cycles, change.rules ?? settings.rules, settings.manualMode).result.expected;
}
