import { useEffect, useMemo, useState } from 'preact/hooks';
import { localMoment } from '../../../engine/src/index.ts';
import type { Lang, ReminderSettings } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { civilDateNoYear, timeText, weekdayText } from '../../i18n/dates.ts';
import { fill, LANGUAGES, texts } from '../../i18n/index.ts';
import { calendarStrings } from '../../i18n/strings/calendar.ts';
import { reminderStrings, reminderTexts } from '../../i18n/strings/reminders.ts';
import { planReminders, reminderLanguage, remindersOn } from '../../logic/reminders.ts';
import type { PermissionState } from '../../platform/platform.ts';
import { ImmersionNotes } from '../../ui/ImmersionNotes.tsx';
import { Button, Empty, Notice, Page, Row, Section, Select, toast, Toggle } from '../../ui/kit.tsx';
import { ReminderPreparationPage } from './ReminderPreparation.tsx';
import { ReminderTimesPage, slotsInUse } from './ReminderTimes.tsx';
import { ReminderWordsPage } from './ReminderWords.tsx';

/** Whether the phone lets the app show notifications, checked again whenever she comes back from its settings. */
function usePermission(): { state: PermissionState | null; exact: PermissionState | null; ask: () => Promise<void>; askExact: () => Promise<void> } {
  const { platform } = useStore();
  const [state, setState] = useState<PermissionState | null>(null);
  const [exact, setExact] = useState<PermissionState | null>(null);
  const readExact = (ask: boolean): Promise<void> => platform.exactReminders(ask).then(setExact, () => setExact(null));
  const read = (ask: boolean): Promise<void> => platform.reminderPermission(ask).then(setState, () => setState('unsupported'));
  useEffect(() => {
    const onShow = (): void => {
      if (document.hidden) return;
      void read(false);
      void readExact(false);
    };
    onShow();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);
  return { state, exact, ask: () => read(true), askExact: () => readExact(true) };
}

export function RemindersPage({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const r = store.settings.reminders;
  const t = texts(reminderStrings);
  const permission = usePermission();
  const on = remindersOn(r);
  const [open, setOpen] = useState<'preparation' | 'times' | 'words' | null>(null);
  const close = (): void => setOpen(null);

  const set = (change: Partial<ReminderSettings>): void => {
    const first = on === 0 && remindersOn({ ...r, ...change }) > 0;
    store.update((d) => Object.assign(d.settings.reminders, change));
    // The phone is asked only now, when the reason is clear.
    if (first && permission.state === 'prompt') void permission.ask();
  };
  const test = async (): Promise<void> => {
    const words = texts(reminderTexts, reminderLanguage(store.data));
    await store.platform.testReminder(words.testTitle, words.testBody);
    toast(t.testSent);
  };
  return (
    <Page title={t.title} onBack={onBack}>
      {on > 0 && permission.state === 'denied' && <Notice tone="warning">{t.denied}</Notice>}
      {on > 0 && permission.state === 'unsupported' && <Notice tone="warning">{t.unsupported}</Notice>}
      {on > 0 && permission.state === 'prompt' && (
        <Notice tone="warning">
          <p>{t.notAsked}</p>
          <Button kind="plain" onClick={() => void permission.ask()}>{t.allow}</Button>
        </Notice>
      )}
      {on > 0 && permission.state === 'granted' && permission.exact !== null && permission.exact !== 'granted' && (
        <Notice>
          <p>{t.exactNeeds}</p>
          <Button kind="plain" onClick={() => void permission.askExact()}>{t.exactAllow}</Button>
        </Notice>
      )}
      <Section title={t.what}>
        <div class="rows">
          <Toggle label={t.termHefsek} hint={t.hefsekHint} checked={r.hefsek} onChange={(hefsek) => set({ hefsek })} />
          {r.hefsek && (
            <div class="sub">
              <Toggle
                label={t.hefsekRepeat} hint={t.hefsekRepeatHint} checked={r.hefsekUntilRecorded}
                onChange={(hefsekUntilRecorded) => set({ hefsekUntilRecorded })}
              />
            </div>
          )}
          <Toggle label={t.checks} checked={r.checks} onChange={(checks) => set({ checks })} />
          {r.checks && (
            <div class="sub">
              <Toggle label={t.checksAfternoon} checked={r.checksAfternoon} onChange={(checksAfternoon) => set({ checksAfternoon })} />
            </div>
          )}
          <Toggle label={t.immersion} checked={r.immersion} onChange={(immersion) => set({ immersion })} />
          <Toggle label={t.onot} hint={t.onotHint} checked={r.onot} onChange={(onot) => set({ onot })} />
          <Toggle label={t.ovulation} checked={r.ovulation} onChange={(ovulation) => set({ ovulation })} />
          <Toggle label={t.health} hint={t.healthHint} checked={r.health} onChange={(health) => set({ health })} />
        </div>
        {store.settings.minhagPending && on > 0 && <Notice>{texts(calendarStrings).minhagPending}</Notice>}
        {(r.immersion || r.health) && <ImmersionNotes />}
        {store.settings.manualMode && !store.settings.minhagPending && (r.onot || r.ovulation) && <Notice>{t.manualNote}</Notice>}
        <p class="hint">{t.channel}</p>
      </Section>
      <div class="rows">
        <Row title={t.preparation} value={!r.preparation.on ? t.off : r.preparation.days.length === 0 ? t.preparationUnfinished : r.preparation.name.trim() || t.on} onClick={() => setOpen('preparation')} />
        {slotsInUse(r).length > 0 && <Row title={t.times} onClick={() => setOpen('times')} />}
        <Row title={t.discreet} value={r.discreet ? t.on : t.off} onClick={() => setOpen('words')} />
      </div>
      <Select<Lang | 'same'>
        label={t.language} value={r.language ?? 'same'} onChange={(v) => set({ language: v === 'same' ? null : v })}
        options={[{ value: 'same', label: t.sameLanguage }, ...LANGUAGES.map((l) => ({ value: l.code, label: l.name }))]}
      />
      <NextReminders on={on > 0} />
      <div class="stack">
        <Button icon="bell" disabled={permission.state !== 'granted'} onClick={() => void test()}>{t.test}</Button>
        {permission.state !== 'granted' && <p class="hint">{t.testNeeds}</p>}
      </div>
      {open === 'preparation' && <ReminderPreparationPage r={r} set={set} onBack={close} />}
      {open === 'times' && <ReminderTimesPage r={r} set={set} onBack={close} />}
      {open === 'words' && <ReminderWordsPage r={r} set={set} lang={reminderLanguage(store.data)} onBack={close} />}
    </Page>
  );
}

const SHOWN_AT_FIRST = 3;

function NextReminders({ on }: { on: boolean }) {
  const store = useStore();
  const t = texts(reminderStrings);
  const [all, setAll] = useState(false);
  const plan = useMemo(() => planReminders(store.data, store.result, Date.now()), [store.data]);
  return (
    <Section title={t.next}>
      {plan.length === 0 && <Empty>{on ? t.nextNone : t.nextOff}</Empty>}
      {plan.length > 0 && (
        <ul class="plan">
          {(all ? plan : plan.slice(0, SHOWN_AT_FIRST)).map((p) => {
            const m = localMoment(p.at, store.settings.location.tz);
            return (
              <li key={p.id}>
                <span class="when num">{`${weekdayText(m.day)}, ${civilDateNoYear(m.day)}, ${timeText(m)}`}</span>
                <strong dir="auto">{p.title}</strong>
                <span dir="auto">{p.body}</span>
              </li>
            );
          })}
        </ul>
      )}
      {!all && plan.length > SHOWN_AT_FIRST && (
        <Button kind="plain" onClick={() => setAll(true)}>{fill(t.showAll, { n: plan.length })}</Button>
      )}
    </Section>
  );
}
