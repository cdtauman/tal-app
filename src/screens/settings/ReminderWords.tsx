import type { DiscreetTerm, Lang } from '../../core/model.ts';
import { texts } from '../../i18n/index.ts';
import { reminderStrings } from '../../i18n/strings/reminders.ts';
import { defaultWord, DISCREET_TERMS } from '../../logic/reminders.ts';
import { Button, Field, Page, Section, Toggle } from '../../ui/kit.tsx';
import type { ReminderPageProps } from './ReminderTimes.tsx';

const TERM_NAMES = {
  hefsek: 'termHefsek', check: 'termCheck', cleanDay: 'termCleanDay', immersion: 'termImmersion', onah: 'termOnah',
  ovulation: 'termOvulation', health: 'termHealth', preparation: 'termPreparation',
} as const satisfies Record<DiscreetTerm, keyof (typeof reminderStrings)['he']>;

/** The neutral words that replace the real terms, each of which can be changed. */
export function ReminderWordsPage({ r, set, lang, onBack }: ReminderPageProps & { lang: Lang }) {
  const t = texts(reminderStrings);
  return (
    <Page title={t.discreet} onBack={onBack}>
      <div class="rows">
        <Toggle label={t.discreet} hint={t.discreetHint} checked={r.discreet} onChange={(discreet) => set({ discreet })} />
      </div>
      {r.discreet && (
        <Section title={t.words} hint={t.wordsHint}>
          {DISCREET_TERMS.map((term) => (
            <Field
              key={term} label={t[TERM_NAMES[term]]} dir="auto" autocomplete="off" maxLength={40} placeholder={defaultWord(term, lang)}
              value={r.discreetWords[term] ?? defaultWord(term, lang)}
              onInput={(e) => set({ discreetWords: { ...r.discreetWords, [term]: e.currentTarget.value } })}
            />
          ))}
          <Button kind="plain" onClick={() => set({ discreetWords: {} })}>{t.resetWords}</Button>
        </Section>
      )}
    </Page>
  );
}
