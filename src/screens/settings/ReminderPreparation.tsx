import type { ReminderSettings } from '../../core/model.ts';
import { fill, texts } from '../../i18n/index.ts';
import { reminderStrings } from '../../i18n/strings/reminders.ts';
import { PREPARATION_TIMES } from '../../logic/reminders.ts';
import { Choice, Field, Page, Toggle } from '../../ui/kit.tsx';
import type { ReminderPageProps } from './ReminderTimes.tsx';

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** A reminder of her own during the seven clean days. */
export function ReminderPreparationPage({ r, set, onBack }: ReminderPageProps) {
  const t = texts(reminderStrings);
  const p = r.preparation;
  const change = (part: Partial<ReminderSettings['preparation']>): void => set({ preparation: { ...p, ...part } });
  return (
    <Page title={t.preparation} onBack={onBack}>
      <div class="rows">
        <Toggle label={t.preparationOn} checked={p.on} onChange={(on) => change({ on })} />
      </div>
      {p.on && (
        <>
          <Field
            label={t.preparationName} dir="auto" autocomplete="off" maxLength={60} value={p.name}
            onInput={(e) => change({ name: e.currentTarget.value })} {...(r.discreet ? { hint: t.preparationDiscreet } : {})}
          />
          <fieldset class="day-picks">
            <legend>{t.preparationDays}</legend>
            {DAYS.map((n) => (
              <label key={n}>
                <input
                  type="checkbox" checked={p.days.includes(n)}
                  onChange={(e) => change({ days: DAYS.filter((d) => (d === n ? e.currentTarget.checked : p.days.includes(d))) })}
                />
                <span>{n}</span>
              </label>
            ))}
          </fieldset>
          {p.days.length === 0 && <p class="hint">{t.preparationNoDays}</p>}
          <Choice
            label={t.preparationAt} value={p.at} onChange={(at) => change({ at })}
            options={[
              { value: 'morning', label: fill(t.morning, { time: PREPARATION_TIMES.morning }) },
              { value: 'noon', label: fill(t.noon, { time: PREPARATION_TIMES.noon }) },
            ]}
          />
        </>
      )}
    </Page>
  );
}
