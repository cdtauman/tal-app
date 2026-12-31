/** Pages with a single question or a little text. */
import type { Lang } from '../../core/model.ts';
import { useStore } from '../../core/store.ts';
import { renamed } from '../../data/cities.ts';
import { fill, LANGUAGES, texts } from '../../i18n/index.ts';
import { common } from '../../i18n/strings/common.ts';
import { settingsStrings } from '../../i18n/strings/settings.ts';
import { setupStrings } from '../../i18n/strings/setup.ts';
import { Choice, Page, Section, Toggle } from '../../ui/kit.tsx';
import { version } from '../../../package.json';

interface Props {
  onBack: () => void;
}

/** Changes the language, and with it the names of listed cities in the settings. Recorded sightings are not touched. */
export function LanguageChoice({ label, labelHidden = false }: { label: string; labelHidden?: boolean }) {
  const store = useStore();
  const change = (language: Lang): void => {
    const { location, recentLocations } = store.settings;
    store.updateSettings({
      language, location: renamed(location, language), recentLocations: recentLocations.map((l) => renamed(l, language)),
    });
  };
  return (
    <Choice
      label={label} labelHidden={labelHidden} value={store.settings.language} onChange={change}
      options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
    />
  );
}

export function LanguagePage({ onBack }: Props) {
  const t = texts(settingsStrings);
  return <Page title={t.language} onBack={onBack}><LanguageChoice label={t.language} labelHidden /></Page>;
}

export function HolidaysPage({ onBack }: Props) {
  const store = useStore();
  const t = texts(settingsStrings);
  return (
    <Page title={t.holidays} onBack={onBack}>
      <Choice
        label={t.holidays} labelHidden value={store.settings.holidays} onChange={(holidays) => store.updateSettings({ holidays })}
        options={[
          { value: 'auto', label: t.holidaysAuto },
          { value: 'israel', label: t.holidaysIsrael },
          { value: 'diaspora', label: t.holidaysDiaspora },
          { value: 'both', label: t.holidaysBoth },
        ]}
      />
    </Page>
  );
}

export function DisplayPage({ onBack }: Props) {
  const store = useStore();
  const { theme, textSize, quickRecord } = store.settings;
  const t = texts(settingsStrings);
  return (
    <Page title={t.display} onBack={onBack}>
      <Choice
        label={t.theme} value={theme} onChange={(v) => store.updateSettings({ theme: v })}
        options={[{ value: 'auto', label: t.themeAuto }, { value: 'light', label: t.themeLight }, { value: 'dark', label: t.themeDark }]}
      />
      <Choice
        label={t.textSize} value={textSize} onChange={(v) => store.updateSettings({ textSize: v })}
        options={[
          { value: 1, label: t.size1 }, { value: 1.15, label: t.size2 }, { value: 1.3, label: t.size3 }, { value: 1.5, label: t.size4 },
        ]}
      />
      <Section>
        <div class="rows">
          <Toggle label={t.quickRecord} hint={t.quickRecordHint} checked={quickRecord} onChange={(v) => store.updateSettings({ quickRecord: v })} />
        </div>
      </Section>
    </Page>
  );
}

export function AboutPage({ onBack }: Props) {
  const t = texts(settingsStrings);
  const c = texts(common);
  const intro = texts(setupStrings);
  return (
    <Page title={t.about} onBack={onBack}>
      <div class="stack">
        <h2>{c.appName}</h2>
        <p class="hint num">{fill(t.version, { version })}</p>
        <p><strong>{intro.introWhat} {intro.introPrivacy}</strong></p>
        <p>{t.aboutWhat}</p>
        <p>{t.aboutPrivacy}</p>
      </div>
      <Section title={c.testNoticeTitle}><p>{c.testNotice}</p></Section>
      <Section title={t.aboutParts}>
        <dl class="facts">
          <div><dt>{t.fonts}</dt><dd><bdi>Rubik, David Libre (SIL Open Font License 1.1)</bdi></dd></div>
          <div><dt>{t.cities}</dt><dd><bdi>city-timezones (MIT)</bdi></dd></div>
          <div><dt>{t.software}</dt><dd><bdi>Preact, Capacitor (MIT)</bdi></dd></div>
        </dl>
      </Section>
    </Page>
  );
}
