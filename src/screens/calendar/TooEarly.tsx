/** What can be done when a sighting cannot be recorded yet. The app does not say what is right; it only opens the way. */
import type { StoredCycle } from '../../core/model.ts';
import { hebrewOfDay, isoText } from '../../i18n/dates.ts';
import { isoFromDay } from '../../../engine/src/index.ts';
import { texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { common } from '../../i18n/strings/common.ts';
import { contactStrings } from '../../i18n/strings/contact.ts';
import { Button } from '../../ui/kit.tsx';
import { askRabbi } from '../contact/AskRabbi.tsx';
import { deleteHefsek } from './actions.tsx';
import type { Opened } from './CalendarScreen.tsx';

export function TooEarlyChoices({ cycle, day, open, record = false }: {
  cycle: StoredCycle; day: number; open: (o: Opened) => void;
  /** Also offers to record a question. The sheet of the day has that button already. */
  record?: boolean;
}) {
  const t = texts(calendarStrings);
  const c = texts(common);
  const ask = (): void => askRabbi({
    subject: c.sighting,
    body: `${c.sighting}: ${isoText(isoFromDay(day))}, ${hebrewOfDay(day)}\n${c.hefsek}: ${isoText(cycle.hefsek!.date)}\n`,
  });
  return (
    <div class="button-row">
      <Button icon="mail" onClick={ask}>{texts(contactStrings).askRabbi}</Button>
      {record && <Button icon="plus" onClick={() => open({ type: 'observation', day })}>{t.addObservation}</Button>}
      <Button icon="pencil" onClick={() => open({ type: 'editHefsek', id: cycle.id })}>{t.editHefsek}</Button>
      <Button icon="trash" onClick={() => void deleteHefsek(cycle)}>{t.undoDeleteHefsek}</Button>
    </div>
  );
}
