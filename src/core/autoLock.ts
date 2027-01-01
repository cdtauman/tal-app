/** Locks the app while it is not in front, after the time she chose. */
import type { Store } from './store.ts';

export function followBackground(store: Store, now: () => number = Date.now): void {
  let hiddenAt = 0;
  store.platform.onBackground(() => {
    hiddenAt = now();
    if (store.phase === 'ready' && store.settings.lockAfterMinutes === 0) store.lock();
  });
  store.platform.onForeground(() => {
    if (hiddenAt && now() - hiddenAt >= store.settings.lockAfterMinutes * 60_000) store.lock();
  });
}
