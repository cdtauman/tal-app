import { useEffect, useState } from 'preact/hooks';
import { useStore } from '../core/store.ts';
import { languageInfo, texts } from '../i18n/index.ts';
import { appStrings } from '../i18n/strings/app.ts';
import { common } from '../i18n/strings/common.ts';
import { CalendarScreen } from '../screens/calendar/CalendarScreen.tsx';
import { ContactScreen } from '../screens/contact/ContactScreen.tsx';
import { ResourcesScreen } from '../screens/resources/ResourcesScreen.tsx';
import { SettingsScreen } from '../screens/settings/SettingsScreen.tsx';
import { SetupScreen } from '../screens/setup/SetupScreen.tsx';
import { VestotScreen } from '../screens/vestot/VestotScreen.tsx';
import { Icon, type IconName } from './icons.tsx';
import { Button, IconButton, MessageHost, Notice, Sheet } from './kit.tsx';
import { DamagedScreen, LockScreen } from './LockScreen.tsx';
import { goTo, usePlace, type Tab } from './nav.ts';

/** Set to true only after a rabbi has approved the calculations and the customs. */
export const RABBI_APPROVED = false;

const TABS: readonly { tab: Tab; icon: IconName; label: keyof (typeof appStrings)['he'] }[] = [
  { tab: 'calendar', icon: 'calendar', label: 'tabCalendar' },
  { tab: 'vestot', icon: 'list', label: 'tabVestot' },
  { tab: 'contact', icon: 'mail', label: 'tabContact' },
  { tab: 'resources', icon: 'book', label: 'tabResources' },
  { tab: 'settings', icon: 'settings', label: 'tabSettings' },
];

/** Language, direction, theme and text size apply to the whole document, sheets included. */
function useDocumentStyle(): void {
  const { language, theme, textSize } = useStore().settings;
  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = languageInfo(language).rtl ? 'rtl' : 'ltr';
    root.style.setProperty('--scale', String(textSize));
    document.title = texts(common, language).appName;
  }, [language, textSize]);
  useEffect(() => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = (): void => {
      document.documentElement.dataset['theme'] = theme === 'dark' || (theme === 'auto' && dark.matches) ? 'dark' : 'light';
    };
    apply();
    dark.addEventListener('change', apply);
    return () => dark.removeEventListener('change', apply);
  }, [theme]);
}

function TestingBar() {
  const [open, setOpen] = useState(false);
  const c = texts(common);
  if (RABBI_APPROVED) return null;
  return (
    <>
      <button type="button" class="testing" onClick={() => setOpen(true)}>
        <Icon name="info" size={18} />
        <span>{c.testNoticeShort}</span>
      </button>
      {open && (
        <Sheet title={c.testNoticeTitle} onClose={() => setOpen(false)} footer={<Button kind="primary" onClick={() => setOpen(false)}>{c.close}</Button>}>
          <p>{c.testNotice}</p>
        </Sheet>
      )}
    </>
  );
}

function Main() {
  const store = useStore();
  const { tab, visit, vestotView } = usePlace();
  const t = texts(appStrings);
  return (
    <div class="shell">
      <header class="topbar">
        <h1>{TABS.filter((x) => x.tab === tab).map((x) => (tab === 'calendar' ? texts(common).appName : t[x.label]))}</h1>
        {store.vault.hasCode && <IconButton icon="lock" label={t.lockNow} onClick={() => store.lock()} />}
      </header>
      <TestingBar />
      {store.saveFailed && <Notice tone="warning">{texts(common).saveFailed}</Notice>}
      <main key={`${tab}-${visit}`}>
        {tab === 'calendar' && <CalendarScreen />}
        {tab === 'vestot' && <VestotScreen view={vestotView ?? 'onot'} />}
        {tab === 'contact' && <ContactScreen />}
        {tab === 'resources' && <ResourcesScreen />}
        {tab === 'settings' && <SettingsScreen />}
      </main>
      <nav class="nav">
        {TABS.map((x) => (
          <button key={x.tab} type="button" aria-current={x.tab === tab ? 'page' : undefined} onClick={() => goTo(x.tab)}>
            <Icon name={x.icon} />
            <span>{t[x.label]}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

export function App() {
  const store = useStore();
  useDocumentStyle();
  return (
    <>
      {store.phase === 'loading' && <main class="gate" aria-busy="true"><p>{texts(appStrings).loading}</p></main>}
      {store.phase === 'locked' && <LockScreen />}
      {store.phase === 'damaged' && <DamagedScreen />}
      {store.phase === 'ready' && (store.data.welcomed ? <Main /> : <SetupScreen />)}
      <MessageHost />
    </>
  );
}
