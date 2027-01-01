/** Choosing a file leaves the app for the phone's list of files, and the app locks on the way. The choice must wait for her. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Settings } from '../src/core/model.ts';
import { followBackground } from '../src/core/autoLock.ts';
import { Store } from '../src/core/store.ts';
import { MemoryPlatform } from './memoryPlatform.ts';

const MINUTE = 60_000;

async function setup(lockAfterMinutes: Settings['lockAfterMinutes'], code = true) {
  const platform = new MemoryPlatform();
  const store = new Store(platform, 'en');
  await store.start();
  store.updateSettings({ lockAfterMinutes });
  if (code) await store.vault.setCode('1234');
  const clock = { now: 1_000_000 };
  followBackground(store, () => clock.now);
  return { platform, store, clock };
}

/** The phone's list of files is open for `away`, and the file comes before the app is back in front, after it, or after unlocking. */
function choose({ platform, store, clock }: Awaited<ReturnType<typeof setup>>, away: number, when: 'before' | 'after' | 'late'): Promise<void> {
  let give = (_text: string): void => undefined;
  platform.picking = () => {
    const file = new Promise<string>((resolve) => { give = resolve; });
    platform.goToBackground();
    clock.now += away;
    return file;
  };
  const done = store.pickFile('backup', '.json');
  return (async () => {
    if (when === 'before') { give('chosen'); await done; }
    platform.comeToForeground();
    if (when === 'after') { give('chosen'); await done; }
    assert.equal(store.phase, 'locked', 'the lock is as strict as it was');
    await store.unlock('1234');
    if (when === 'late') { give('chosen'); await done; }
  })();
}

for (const [minutes, away] of [[0, 5_000], [1, 2 * MINUTE], [5, 6 * MINUTE], [15, 16 * MINUTE]] as const) {
  for (const when of ['before', 'after', 'late'] as const) {
    test(`locking after ${minutes} minutes: the chosen file is there after unlocking (${when})`, async () => {
      const w = await setup(minutes);
      await choose(w, away, when);
      assert.equal(w.store.phase, 'ready');
      assert.deepEqual(w.store.picked, { for: 'backup', text: 'chosen' });
    });
  }
}

test('back before the time to lock: nothing locks, and the file is there', async () => {
  const w = await setup(5);
  w.platform.picking = async () => { w.platform.goToBackground(); w.clock.now += MINUTE; w.platform.comeToForeground(); return 'chosen'; };
  await w.store.pickFile('backup', '.json');
  assert.equal(w.store.phase, 'ready');
  assert.equal(w.store.picked?.text, 'chosen');
});

test('leaving the page drops the file, also one that has not come yet; locking does not', async () => {
  const { platform, store } = await setup(0);
  platform.picking = async () => 'chosen';
  await store.pickFile('backup', '.json');
  store.lock();
  // The page disappears with the lock, and asks to drop its file as on any other leaving.
  store.dropPicked();
  await store.unlock('1234');
  assert.equal(store.picked?.text, 'chosen');
  store.dropPicked();
  assert.equal(store.picked, null);

  let give = (_text: string): void => undefined;
  platform.picking = () => new Promise((resolve) => { give = resolve; });
  const late = store.pickFile('backup', '.json');
  store.dropPicked();
  give('late');
  await late;
  assert.equal(store.picked, null);
});

test('no file was chosen, or it could not be read', async () => {
  const { platform, store } = await setup(0);
  await store.pickFile('backup', '.json');
  assert.equal(store.picked, null);
  platform.picking = () => { platform.goToBackground(); return Promise.reject(new Error('The file is gone')); };
  await store.pickFile('import', '.csv');
  await store.unlock('1234');
  assert.deepEqual(store.picked, { for: 'import', text: null }, 'she hears about it also after unlocking');
});

test('restoring or deleting everything leaves no chosen file behind', async () => {
  const { platform, store } = await setup(0);
  platform.picking = async () => 'chosen';
  await store.pickFile('backup', '.json');
  store.applyBackup(structuredClone(store.data));
  assert.equal(store.picked, null);
  await store.pickFile('import', '.csv');
  await store.eraseAll();
  assert.equal(store.picked, null);
});

test('without a code the app does not lock', async () => {
  const { platform, store } = await setup(0, false);
  platform.goToBackground();
  platform.comeToForeground();
  assert.equal(store.phase, 'ready');
});
