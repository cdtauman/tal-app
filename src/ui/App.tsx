import { useEffect, useLayoutEffect } from 'preact/hooks';
import { useStore } from '../core/store.ts';
import { languageInfo, texts } from '../i18n/index.ts';
import { appStrings } from '../i18n/strings/app.ts';
import { common } from '../i18n/strings/common.ts';
import { CalendarScreen } from '../screens/calendar/CalendarScreen.tsx';
import { AskRabbiHost } from '../screens/contact/AskRabbi.tsx';
import { ContactScreen } from '../screens/contact/ContactScreen.tsx';
import { ResourcesScreen } from '../screens/resources/ResourcesScreen.tsx';
import { SettingsScreen } from '../screens/settings/SettingsScreen.tsx';
import { SetupScreen } from '../screens/setup/SetupScreen.tsx';
import { VestotScreen } from '../screens/vestot/VestotScreen.tsx';
import { Icon, type IconName } from './icons.tsx';
import { dismissMessages, MessageHost, Notice } from './kit.tsx';
import { DamagedScreen, LockScreen, UnreadableScreen } from './LockScreen.tsx';
import { goTo, usePlace, type Tab } from './nav.ts';
import { LockButton, TestingBar } from './TopBar.tsx';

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

function Main() {
  const store = useStore();
  const { tab, visit, vestotView } = usePlace();
  const t = texts(appStrings);
  useEffect(() => {
    void store.platform.setLightStatusIcons(true).catch(() => undefined);
    return () => void store.platform.setLightStatusIcons(false).catch(() => undefined);
  }, []);
  // A file that came after unlocking, when she is already somewhere else in the app.
  useEffect(() => {
    const place = store.picked && (store.picked.for === 'backup' ? 'settings' : 'contact');
    if (place && place !== tab) goTo(place);
  }, [store.picked]);
  return (
    <div class="shell">
      {/* The calendar has a header of its own, with the message for today. */}
      {tab !== 'calendar' && (
        <>
          <header class="topbar">
            <h1>{TABS.filter((x) => x.tab === tab).map((x) => t[x.label])}</h1>
            <LockButton />
          </header>
          <TestingBar />
        </>
      )}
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
      <AskRabbiHost />
    </div>
  );
}

export function App() {
  const store = useStore();
  useDocumentStyle();
  // A question or a message from before the lock must not stay above it, where anyone can read and answer it.
  useLayoutEffect(() => {
    if (store.phase === 'locked') dismissMessages();
  }, [store.phase]);
  return (
    <>
      {store.phase === 'loading' && <main class="gate" aria-busy="true"><p>{texts(appStrings).loading}</p></main>}
      {store.phase === 'locked' && <LockScreen />}
      {store.phase === 'damaged' && <DamagedScreen />}
      {store.phase === 'unreadable' && <UnreadableScreen />}
      {store.phase === 'ready' && (store.data.welcomed ? <Main /> : <SetupScreen />)}
      <MessageHost />
    </>
  );
}
