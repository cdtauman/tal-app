/** Keeps the phone's scheduled reminders in step with the data. */
import { computeHistory } from '../core/history.ts';
import type { AppData } from '../core/model.ts';
import type { Store } from '../core/store.ts';
import { planReminders } from './reminders.ts';

const QUIET_MS = 600;

/** Returns a function that stops following the store. */
export function startReminders(store: Store, quietMs = QUIET_MS): () => void {
  /** The data as it was at the last change, so that locking right after a change does not lose it. */
  let waiting: Readonly<AppData> | null = null;
  let seen: Readonly<AppData> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // One at a time: the platform first cancels the old list and then schedules the new one.
  let queue: Promise<void> = Promise.resolve();

  const flush = (): void => {
    clearTimeout(timer);
    const data = waiting;
    waiting = null;
    if (!data) return;
    queue = queue
      .then(() => {
        const { result } = computeHistory(data.cycles, data.settings.rules, data.settings.manualMode);
        const plan = planReminders(data, result, Date.now());
        return store.platform.scheduleReminders(plan.map(({ id, at, title, body }) => ({ id, at, title, body })));
      })
      .catch((e: unknown) => console.error(e));
  };

  const changed = (): void => {
    if (store.phase !== 'ready') {
      // Locked: what is already scheduled stays, and a change made just before is still carried out.
      seen = null;
      flush();
      return;
    }
    if (store.data === seen) return;
    seen = store.data;
    waiting = store.data;
    clearTimeout(timer);
    timer = setTimeout(flush, quietMs);
  };

  store.platform.onForeground(() => {
    if (store.phase !== 'ready') return;
    waiting = store.data;
    flush();
  });
  changed();
  const stop = store.subscribe(changed);
  return () => {
    clearTimeout(timer);
    stop();
  };
}
