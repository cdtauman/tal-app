import '@fontsource/david-libre/hebrew-500.css';
import '@fontsource/david-libre/hebrew-700.css';
import '@fontsource/david-libre/latin-500.css';
import '@fontsource/david-libre/latin-700.css';
import '@fontsource-variable/rubik/index.css';
import './ui/theme.css';
import './ui/screens.css';
import { render } from 'preact';
import { followBackground } from './core/autoLock.ts';
import type { Lang } from './core/model.ts';
import { setStore, Store } from './core/store.ts';
import { LANGUAGES } from './i18n/index.ts';
import { startReminders } from './logic/reminderSync.ts';
import { platform } from './platform/index.ts';
import { App } from './ui/App.tsx';
import { currentTab, goTo } from './ui/nav.ts';
import { closeTopOverlay } from './ui/overlay.ts';

/** Hebrew first; another supported device language is only the starting suggestion on the first run. */
function firstLanguage(): Lang {
  const device = navigator.language.slice(0, 2);
  return LANGUAGES.find((l) => l.code === device)?.code ?? 'he';
}

const store = new Store(platform, firstLanguage());
setStore(store);

followBackground(store);
/** Files that were shared are removed once there was time enough to send them. */
const cleanShared = (): void => void platform.cleanShared(false).catch((e: unknown) => console.error(e));
platform.onForeground(cleanShared);
cleanShared();
platform.onBackButton(() => {
  if (closeTopOverlay()) return true;
  if (store.phase === 'ready' && currentTab() !== 'calendar') {
    goTo('calendar');
    return true;
  }
  return false;
});

render(<App />, document.getElementById('app')!);
void store.start().then(() => startReminders(store));
store.subscribe(() => void platform.setSecureScreen(store.settings.hideInRecents));
