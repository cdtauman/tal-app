import { useEffect, useState } from 'preact/hooks';
import { getStore, useStore } from '../../core/store.ts';
import { languageInfo, plural, texts } from '../../i18n/index.ts';
import { locationStrings } from '../../i18n/strings/location.ts';
import { minhagStrings } from '../../i18n/strings/minhag.ts';
import { policyPageStrings } from '../../i18n/strings/policy.ts';
import { reminderStrings } from '../../i18n/strings/reminders.ts';
import { settingsStrings } from '../../i18n/strings/settings.ts';
import { remindersOn } from '../../logic/reminders.ts';
import { confirmAction, Row, Section, Segmented, Toggle } from '../../ui/kit.tsx';
import { eraseAll } from '../../ui/LockScreen.tsx';
import { goTo } from '../../ui/nav.ts';
import { BackupPage } from './BackupPage.tsx';
import { LocationPage } from './LocationPage.tsx';
import { MinhagPage } from './MinhagPage.tsx';
import { minhagName } from './minhagText.ts';
import { PrivacyPage } from './PrivacyPage.tsx';
import { RemindersPage } from './RemindersPage.tsx';
import { RulesPage } from './RulesPage.tsx';
import { AboutPage, DisplayPage, HolidaysPage, LanguagePage } from './SmallPages.tsx';

const PAGES = {
  minhag: MinhagPage, reminders: RemindersPage, location: LocationPage, holidays: HolidaysPage, language: LanguagePage,
  display: DisplayPage, privacy: PrivacyPage, backup: BackupPage, rules: RulesPage, about: AboutPage,
};

async function setManualMode(on: boolean, was: boolean): Promise<void> {
  const t = texts(settingsStrings);
  const sure = !on || was || await confirmAction({ title: t.manualTitle, body: <p>{t.manualBody}</p>, confirm: t.manualConfirm });
  // Saving even after a refusal draws the switch again in its true position.
  getStore().updateSettings(sure ? { manualMode: on } : {});
}

async function eraseEverything(): Promise<void> {
  const t = texts(settingsStrings);
  const sure = await confirmAction({
    title: t.eraseTitle, body: <><p>{t.eraseBody}</p><p><strong>{t.eraseForever}</strong></p></>, confirm: t.eraseConfirm, danger: true,
  });
  if (!sure) return;
  if (await eraseAll()) goTo('calendar');
}

export function SettingsScreen() {
  const store = useStore();
  const { settings } = store;
  const [open, setOpen] = useState<keyof typeof PAGES | null>(null);
  // The app was locked while she chose the file: back to where she was.
  useEffect(() => {
    if (store.picked?.for === 'backup') setOpen('backup');
  }, [store.picked]);
  const t = texts(settingsStrings);
  const r = texts(reminderStrings);
  const kinds = remindersOn(settings.reminders);
  const holidays = {
    auto: t.holidaysAuto, israel: t.holidaysIsrael, diaspora: t.holidaysDiaspora, both: t.holidaysBoth,
  }[settings.holidays];
  const theme = { auto: t.themeAuto, light: t.themeLight, dark: t.themeDark }[settings.theme];
  const Opened = open && PAGES[open];
  return (
    <div class="content">
      <Section title={t.groupCalculation}>
        <div class="rows">
          <Row title={texts(minhagStrings).title} value={settings.minhagPending ? texts(minhagStrings).notChosen : minhagName(settings.minhag)} onClick={() => setOpen('minhag')} />
          <Row title={texts(locationStrings).pageTitle} value={settings.location.name} onClick={() => setOpen('location')} />
          <div class="setting-inline">
            <span>{t.calendarType}</span>
            <Segmented
              label={t.calendarType} value={settings.calendar} onChange={(calendar) => store.updateSettings({ calendar })}
              options={[{ value: 'civil', label: t.civil }, { value: 'hebrew', label: t.hebrew }]}
            />
          </div>
          <Row title={t.holidays} value={holidays} onClick={() => setOpen('holidays')} />
          <Toggle label={t.manual} hint={t.manualHint} checked={settings.manualMode} onChange={(on) => {
              if (settings.minhagPending && !on) setOpen('minhag');
              void setManualMode(on || settings.minhagPending, settings.manualMode);
            }} />
        </div>
      </Section>
      <Section title={t.groupUse}>
        <div class="rows">
          <Row title={r.title} value={kinds === 0 ? r.allOff : plural(r.onCount, kinds)} onClick={() => setOpen('reminders')} />
          <Row title={t.language} value={languageInfo(settings.language).name} onClick={() => setOpen('language')} />
          <Row title={t.display} value={theme} onClick={() => setOpen('display')} />
        </div>
      </Section>
      <Section title={t.groupPrivacy}>
        <div class="rows">
          <Row title={t.privacy} value={store.vault.hasCode ? t.lockOn : t.lockOff} onClick={() => setOpen('privacy')} />
          <Row title={t.backup} value={t.backupValue} onClick={() => setOpen('backup')} />
          <button type="button" class="row row-danger" onClick={() => void eraseEverything()}>
            <span class="row-text"><span class="row-title">{t.erase}</span></span>
          </button>
        </div>
      </Section>
      <Section title={t.groupInfo}>
        <div class="rows">
          <Row title={texts(policyPageStrings).title} value={t.rulesValue} onClick={() => setOpen('rules')} />
          <Row title={t.about} onClick={() => setOpen('about')} />
        </div>
      </Section>
      {Opened && <Opened onBack={() => setOpen(null)} />}
    </div>
  );
}
